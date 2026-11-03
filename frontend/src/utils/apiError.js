export function getErrorMessage(error) {
  const data = error.response?.data;
  if (data?.errors?.length) {
    return data.errors.map((item) => item.message).join('. ');
  }
  if (data?.message) return data.message;
  return 'Server belum bisa dihubungi. Coba lagi beberapa saat lagi.';
}
