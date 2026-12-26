// Mağazadaki tek sponsorlu yer (Keşfet sayfası, "Bugün öne çıkanlar"ın altı). null iken mağazada hiçbir şey görünmez.
// Bilgi sistemle birlikte gelir: reklam için internete bağlanılmaz, gösterim ya da tıklama sayılmaz.
// Resim shell/assets/sponsor/ içine konur (kare, en az 128x128, png ya da webp).
// Örnek:
//   window.SPONSOR = { ad: 'Örnek', yazi: 'Kısa bir tanıtım', adres: 'https://example.com', resim: 'ornek.png', bitis: '2027-03-01' };
// bitis: son gösterileceği gün. O günden sonra kart kendiliğinden kalkar. Boş bırakılamaz.
window.SPONSOR = null;
