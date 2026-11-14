export function accountItems(role) {
  if (['OWNER', 'ADMIN'].includes(role)) {
    return [
      { to: '/admin', label: 'Panel admin' },
      { to: '/profil', label: 'Profil' },
    ];
  }
  return [
    { to: '/akun', label: 'Akun' },
    { to: '/pesanan', label: 'Pesanan saya' },
    { to: '/saldo', label: 'Saldo' },
    { to: '/wishlist', label: 'Wishlist' },
    { to: '/bantuan/tiket', label: 'Tiket bantuan' },
    { to: '/profil', label: 'Profil' },
  ];
}
