// hama-ram: Hama OS bellek yöneticisi (root servisi, hama-ram.service).
// Bellek dolunca bilgisayar diske saplanıp donuyordu. Bu program beklemeden sırayla şunları yapar:
//   1) Bellek daralınca arka plandaki uygulamaların belleği sıkıştırılmış alana (zram) atılır; açık kalırlar.
//   2) Yetmezse en uzun süredir kullanılmayan arka plan uygulaması kapatılır (geri dönülünce sayfa yeniden yüklenir).
//   3) O da yoksa belleği dolduran program kapatılır. Kabuk, ekran sunucusu ve ses hiçbir zaman seçilmez.
// Hangi sürecin ne olduğunu kabuk yazar: /run/user/<uid>/hama-ram, satır başına "<pid> <sıra>".
//   0 kabuk (korunur, ekran çizenler önce çalışır)  1 öndeki uygulama  2 arka planda ses çalan  3+ arka plan (büyük olan önce gider)
// Kendisi belleğe kilitlidir ve diske dokunmaz: sistem tıkanmışken de çalışır.
#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/uio.h>
#include <time.h>
#include <unistd.h>
#ifndef MADV_PAGEOUT
#define MADV_PAGEOUT 21
#endif
#define MAXP 256
#define ELECTRON "/opt/hama/electron/electron"

struct proc { int pid, rank, gpu; unsigned long long start; double since, paged; };
static struct proc P[MAXP]; static int NP;
static long total, avail, swtotal, swfree;
static int self;

static double now(void) { struct timespec t; clock_gettime(CLOCK_BOOTTIME, &t); return t.tv_sec + t.tv_nsec / 1e9; }
static void say(const char *f, ...) { va_list a; va_start(a, f); vdprintf(2, f, a); va_end(a); }
static int slurp(const char *p, char *b, int n) {
  int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK); if (f < 0) return -1;
  int r = 0, k; while (r < n - 1 && (k = read(f, b + r, n - 1 - r)) > 0) r += k;
  close(f); b[r] = 0; return r;
}
static void put(const char *p, const char *v) { int f = open(p, O_WRONLY | O_CLOEXEC); if (f >= 0) { if (write(f, v, strlen(v)) < 0) {} close(f); } }
static long field(const char *b, const char *k) { const char *s = strstr(b, k); return s ? atol(s + strlen(k)) : 0; }
static void meminfo(void) {
  static char b[4096]; if (slurp("/proc/meminfo", b, sizeof b) <= 0) return;
  total = field(b, "MemTotal:"); avail = field(b, "MemAvailable:"); swtotal = field(b, "SwapTotal:"); swfree = field(b, "SwapFree:");
}
static unsigned long long started(int pid) {
  char p[64], b[1024]; snprintf(p, sizeof p, "/proc/%d/stat", pid); if (slurp(p, b, sizeof b) <= 0) return 0;
  char *s = strrchr(b, ')'); if (!s) return 0; s += 2;
  for (int i = 3; i < 22 && s; i++) { s = strchr(s, ' '); if (s) s++; }
  return s ? strtoull(s, 0, 10) : 0;
}
static int uidof(int pid) { char p[64]; struct stat s; char b[2048]; snprintf(p, sizeof p, "/proc/%d/status", pid); if (stat(p, &s) || slurp(p, b, sizeof b) <= 0) return -1; const char *u = strstr(b, "\nUid:"); return u ? atoi(u + 5) : -1; }
// RSS + zram'deki payı (KB)
static long sizeof_(int pid) { char p[64], b[4096]; snprintf(p, sizeof p, "/proc/%d/status", pid); if (slurp(p, b, sizeof b) <= 0) return 0; return field(b, "RssAnon:") + field(b, "VmSwap:"); }
static void exeof(int pid, char *b, int n) { char p[64]; snprintf(p, sizeof p, "/proc/%d/exe", pid); int r = readlink(p, b, n - 1); b[r > 0 ? r : 0] = 0; char *d = strstr(b, " (deleted)"); if (d) *d = 0; }
static int adjof(int pid) { char p[64], b[32]; snprintf(p, sizeof p, "/proc/%d/oom_score_adj", pid); return slurp(p, b, sizeof b) > 0 ? atoi(b) : 0; }

// İş parçacıklarının önceliği. Chromium'un kendi ayarladığı (ses, çizim) iş parçacıklarına dokunulmaz.
static void prio(int pid, int v) {
  char p[64]; snprintf(p, sizeof p, "/proc/%d/task", pid); DIR *d = opendir(p); if (!d) return; struct dirent *e;
  while ((e = readdir(d))) {
    int t = atoi(e->d_name); if (t <= 0) continue; errno = 0; int c = getpriority(PRIO_PROCESS, t); if (c == -1 && errno) continue;
    if (c != v && (c == 0 || c == 10 || c == -6)) setpriority(PRIO_PROCESS, t, v);
  }
  closedir(d);
}
static void apply(struct proc *q) {
  char p[64], v[16]; int a = q->rank == 0 ? -600 : q->rank == 1 ? 300 : q->rank == 2 ? 500 : 700 + (q->rank > 32 ? 32 : q->rank) * 8;
  snprintf(p, sizeof p, "/proc/%d/oom_score_adj", q->pid); snprintf(v, sizeof v, "%d", a); put(p, v);
  if (q->rank == 0) { if (q->gpu) prio(q->pid, -6); } else prio(q->pid, q->rank >= 3 ? 10 : 0);
}
// Kabuğun yazdığı liste. Yalnızca o kullanıcının Hama süreçleri kabul edilir.
static void ranks(void) {
  static struct timespec seen[64]; static int seenu[64], ns; static char b[16384]; static struct proc N[MAXP]; int nn = 0, ch = 0; double t = now();
  DIR *d = opendir("/run/user"); if (!d) return; struct dirent *e; char p[128];
  int fu[64], nf = 0; struct timespec ft[64];
  while ((e = readdir(d)) && nf < 64) {
    int u = atoi(e->d_name); if (u < 1000) continue; struct stat s; snprintf(p, sizeof p, "/run/user/%d/hama-ram", u);
    if (lstat(p, &s) || !S_ISREG(s.st_mode) || (int)s.st_uid != u) continue; fu[nf] = u; ft[nf++] = s.st_mtim;
  }
  closedir(d);
  if (nf != ns) ch = 1; for (int i = 0; i < nf && !ch; i++) if (seenu[i] != fu[i] || seen[i].tv_sec != ft[i].tv_sec || seen[i].tv_nsec != ft[i].tv_nsec) ch = 1;
  if (!ch) return; ns = nf; for (int i = 0; i < nf; i++) { seenu[i] = fu[i]; seen[i] = ft[i]; }
  for (int i = 0; i < nf; i++) {
    snprintf(p, sizeof p, "/run/user/%d/hama-ram", fu[i]); if (slurp(p, b, sizeof b) <= 0) continue;
    for (char *s = b; s && *s && nn < MAXP; s = strchr(s, '\n'), s = s ? s + 1 : 0) {
      int pid = 0, r = -1; char g = 0; if (sscanf(s, "%d %d %c", &pid, &r, &g) < 2 || pid < 2 || r < 0 || uidof(pid) != fu[i]) continue;
      char x[256]; exeof(pid, x, sizeof x); int comp = !strncmp(x, "/usr/local/bin/hama-c", 21) || !strcmp(x, "/usr/bin/cage"); if (strcmp(x, ELECTRON) && !(comp && r == 0)) continue;
      struct proc q = { pid, r, g == 'c' || comp, started(pid), t, -1000 }; int same = 0; if (!q.start) continue;
      for (int k = 0; k < NP; k++) if (P[k].pid == pid && P[k].start == q.start) { if ((P[k].rank >= 3) == (r >= 3)) { q.since = P[k].since; q.paged = P[k].paged; } same = P[k].rank == r; }
      if (!same) apply(&q); N[nn++] = q;
    }
  }
  memcpy(P, N, sizeof(struct proc) * nn); NP = nn;
}
static int alive(struct proc *q) { return started(q->pid) == q->start; }

// Sürecin kendi (dosyaya bağlı olmayan) belleğini sıkıştırılmış alana gönder. Süreç açık kalır.
static void pageout(struct proc *q) {
  static char b[1 << 20]; char p[64]; long before = avail; int fd = syscall(SYS_pidfd_open, q->pid, 0); if (fd < 0) return;
  snprintf(p, sizeof p, "/proc/%d/maps", q->pid); int n = slurp(p, b, sizeof b); struct iovec v[256]; int c = 0;
  for (char *s = b; n > 0 && *s;) {
    unsigned long a, z, ino; char m[8]; char *nl = strchr(s, '\n'); if (nl) *nl = 0; else break;
    if (sscanf(s, "%lx-%lx %7s %*s %*s %lu", &a, &z, m, &ino) == 4 && m[1] == 'w' && m[3] == 'p' && !ino && !strstr(s, "[stack")) {
      v[c].iov_base = (void *)a; v[c++].iov_len = z - a;
      if (c == 256) { for (int i = 0; i < c; i++) syscall(SYS_process_madvise, fd, &v[i], 1UL, MADV_PAGEOUT, 0U); c = 0; }
    }
    s = nl + 1;
  }
  for (int i = 0; i < c; i++) syscall(SYS_process_madvise, fd, &v[i], 1UL, MADV_PAGEOUT, 0U);
  close(fd); q->paged = now(); meminfo();
  say("arka plan sıkıştırıldı: pid %d, boş bellek %ld -> %ld MB\n", q->pid, before >> 10, avail >> 10);
}
static void end(int pid, unsigned long long st, const char *why) {
  char x[256]; exeof(pid, x, sizeof x); long s = sizeof_(pid); int fd = syscall(SYS_pidfd_open, pid, 0); if (fd < 0) return;
  if (started(pid) == st && !syscall(SYS_pidfd_send_signal, fd, SIGKILL, 0, 0)) {
#ifdef SYS_process_mrelease
    syscall(SYS_process_mrelease, fd, 0);
#endif
    struct pollfd w = { fd, POLLIN, 0 }; poll(&w, 1, 800);
    say("kapatıldı (%s): pid %d %s %ld MB; boş %ld MB, takas boş %ld/%ld MB\n", why, pid, strrchr(x, '/') ? strrchr(x, '/') + 1 : x, s >> 10, avail >> 10, swfree >> 10, swtotal >> 10);
  }
  close(fd);
}
// Listede olmayan en büyük program: bile bile feda edilebilir olanlar (virüs taraması) ya da belleğin beşte birini aşan kullanıcı programı
static int other(int soft, long *sz) {
  DIR *d = opendir("/proc"); if (!d) return 0; struct dirent *e; int best = 0; *sz = 0;
  while ((e = readdir(d))) {
    int pid = atoi(e->d_name); if (pid < 2 || pid == self) continue; int skip = 0; for (int i = 0; i < NP; i++) if (P[i].pid == pid) skip = 1; if (skip) continue;
    long s = sizeof_(pid); if (s < 100 << 10 || s <= *sz) continue;
    if (soft ? adjof(pid) != 1000 : (uidof(pid) < 1000 || s < total / 5)) continue;
    char x[256]; exeof(pid, x, sizeof x); if (!strncmp(x, "/usr/local/bin/hama-c", 21) || !strcmp(x, "/usr/bin/cage")) continue;
    *sz = s; best = pid;
  }
  closedir(d); return best;
}
static void relieve(int hard) {
  struct proc *b = 0; long bs = 0, os; int o;
  if ((o = other(1, &os))) return end(o, started(o), "tarama");
  for (int i = 0; i < NP; i++) if (P[i].rank >= 3 && alive(&P[i])) { long s = sizeof_(P[i].pid); if (!b || P[i].rank > b->rank || (P[i].rank == b->rank && s > bs)) { b = &P[i]; bs = s; } }
  if (b) return end(b->pid, b->start, "arka plan");
  if (!hard) return;
  for (int i = 0; i < NP; i++) if (P[i].rank > 0 && alive(&P[i])) { long s = sizeof_(P[i].pid); if (s > bs) { b = &P[i]; bs = s; } }
  o = other(0, &os); if (o && os > bs) return end(o, started(o), "belleği dolduran program");
  if (b) end(b->pid, b->start, "belleği dolduran uygulama");
}
static double stall(void) { // bellek beklerken her şeyin durduğu süre (saniye, toplam)
  char b[512]; if (slurp("/proc/pressure/memory", b, sizeof b) <= 0) return 0; char *f = strstr(b, "full"); f = f ? strstr(f, "total=") : 0; return f ? strtoull(f + 6, 0, 10) / 1e6 : 0;
}
int main(void) {
  self = getpid(); setpriority(PRIO_PROCESS, 0, -15); put("/proc/self/oom_score_adj", "-1000");
  struct pollfd w = { open("/proc/pressure/memory", O_RDWR | O_NONBLOCK | O_CLOEXEC), POLLPRI, 0 };
  const char *trg = "some 120000 1000000"; if (w.fd >= 0 && write(w.fd, trg, strlen(trg) + 1) < 0) { close(w.fd); w.fd = -1; }
  meminfo(); say("bellek yöneticisi: %ld MB bellek, %ld MB sıkıştırılmış alan, uyarı %s\n", total >> 10, swtotal >> 10, w.fd >= 0 ? "var" : "yok");
  if (mlockall(MCL_CURRENT | MCL_FUTURE)) say("belleğe kilitlenemedi\n");
  ranks(); double ls = stall(), lt = now(), kill_ = 0; int bad = 0;
  for (;;) {
    // Bellek bolken beş saniyede bir iki küçük dosya okunur; daralınca çekirdek uyandırır
    int tight = avail < total * 3 / 10, r = poll(&w, w.fd >= 0, bad ? 250 : tight ? 1000 : 5000); if (r > 0 && w.revents & POLLERR) { close(w.fd); w.fd = -1; }
    meminfo(); ranks(); double t = now(), s = stall(), dt = t - lt; double full = 0; if (dt >= .2) { full = (s - ls) / dt; ls = s; lt = t; }
    int nosw = swfree < swtotal * 15 / 100 || !swtotal;
    int crit = (avail < total * 8 / 100 && nosw) || (full > .25 && avail < total * 15 / 100), hard = (avail < total * 4 / 100 && nosw) || full > .5;
    bad = crit ? bad + 1 : 0;
    // Önce sıkıştırılır (uygulama açık kalır); kapatma ancak bu yetmezse. Az önce arka plana geçen, sıkışıklık yoksa birkaç saniye bekler
    int did = 0;
    if (avail < total * 3 / 10 && swfree > swtotal / 4) for (int i = 0; i < NP && (!did || crit); i++)
      if (P[i].rank >= 3 && (crit || t - P[i].since > 6) && t - P[i].paged > 90 && alive(&P[i])) { pageout(&P[i]); did = 1; }
    if (did) { ls = stall(); lt = now(); continue; }
    if (crit && bad > 1 && t - kill_ > 1.2) { relieve(hard || bad > 6); kill_ = now(); ls = stall(); lt = now(); continue; }
    if (r > 0) usleep(200000);
  }
}
