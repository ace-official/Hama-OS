# Hama OS Developer terminali (root, hama-devshell@<kullanıcı>.service).
# /run/hama-devshell/term.sock: her bağlantı kendi kabuğunu (pty) açar. Yalnızca o kullanıcı bağlanabilir.
# İstemciden: 1 bayt tür ('i' giriş, 'r' boyut "sütun satır") + 4 bayt uzunluk + veri. İstemciye: ham çıktı.
import fcntl, os, pty, pwd, select, signal, socket, struct, sys, termios

SOCK = '/run/hama-devshell/term.sock'
user = pwd.getpwnam(sys.argv[1])
if not 1000 <= user.pw_uid < 60000:
    sys.exit(2)


def size(fd, cols, rows):
    cols, rows = max(2, min(cols, 1000)), max(1, min(rows, 1000))
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))


def shell():
    env = {
        'TERM': 'xterm-256color', 'COLORTERM': 'truecolor', 'LANG': 'C.UTF-8', 'HOME': '/root', 'USER': 'root', 'LOGNAME': 'root', 'SHELL': '/bin/bash',
        'PATH': '/usr/local/lib/hama/devbin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin',
        'HAMA_USER': user.pw_name, 'HAMA_SOCK': '/run/user/%d/hama-dev.sock' % user.pw_uid,
    }
    try:
        os.chdir('/root')
    except OSError:
        os.chdir('/')
    os.execve('/usr/bin/bash', ['bash', '--rcfile', '/usr/local/lib/hama/devrc', '-i'], env)


def serve(c):
    signal.signal(signal.SIGCHLD, signal.SIG_DFL)
    pid, fd = pty.fork()
    if pid == 0:
        c.close()
        shell()
    size(fd, 80, 24)
    buf = b''
    try:
        while True:
            r, _, _ = select.select([c, fd], [], [])
            if fd in r:
                try:
                    d = os.read(fd, 65536)
                except OSError:
                    d = b''
                if not d:
                    break
                c.sendall(d)
            if c in r:
                d = c.recv(65536)
                if not d:
                    break
                buf += d
                while len(buf) >= 5:
                    n = struct.unpack('>I', buf[1:5])[0]
                    if n > 4 << 20:
                        return
                    if len(buf) < 5 + n:
                        break
                    kind, data, buf = buf[:1], buf[5:5 + n], buf[5 + n:]
                    if kind == b'i':
                        while data:
                            data = data[os.write(fd, data):]
                    elif kind == b'r':
                        try:
                            a, b = data.split()
                            size(fd, int(a), int(b))
                        except ValueError:
                            pass
    except OSError:
        pass
    finally:
        try:
            os.killpg(pid, signal.SIGHUP)
        except OSError:
            pass
        c.close()


signal.signal(signal.SIGCHLD, signal.SIG_IGN)
s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
if os.path.exists(SOCK):
    os.unlink(SOCK)
os.umask(0o177)
s.bind(SOCK)
os.chown(SOCK, user.pw_uid, user.pw_gid)
os.umask(0o022)
s.listen(8)
while True:
    c, _ = s.accept()
    uid = struct.unpack('3i', c.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))[1]
    if uid not in (0, user.pw_uid):
        c.close()
        continue
    if os.fork() == 0:
        s.close()
        serve(c)
        os._exit(0)
    c.close()
