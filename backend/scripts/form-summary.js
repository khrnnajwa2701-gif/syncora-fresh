// Merangkum isian formulir tiap SKU dari respons katalog Melo (GET /pricelists). Dipisah supaya bisa diuji tanpa jaringan.
// Sumber format: dokumentasi Melo H2H. meta.inquiry_forms[kunci].fields berisi key, name, type (dan notice).
// Aturan Melo: field pertama = customer_target, field kedua = customer_target_zone, sisanya additional_data.

export function summarizeForms(body, wantedSkus) {
  const data = Array.isArray(body?.data) ? body.data : [];
  const forms = body?.meta?.inquiry_forms ?? {};
  const found = [];
  for (const sku of wantedSkus) {
    const item = data.find((entry) => entry?.sku_code === sku);
    if (!item) continue;
    const form = forms[item.inquiry_form_key];
    found.push({ sku, name: item.name, formKey: item.inquiry_form_key ?? null, form: form ?? null });
  }
  return found;
}

export function describeForm({ sku, name, formKey, form }) {
  const lines = [`${sku} | ${name}`];
  if (!form || !Array.isArray(form.fields)) {
    lines.push(`  Formulir tidak ditemukan di respons (kunci: ${formKey ?? 'kosong'}).`);
    return lines.join('\n');
  }
  form.fields.forEach((field, index) => {
    const role = index === 0 ? 'customer_target' : index === 1 ? 'customer_target_zone' : `additional_data.${field.key}`;
    lines.push(`  ${index + 1}. ${field.name ?? field.key} (${field.type ?? '?'}) -> kirim sebagai ${role}`);
    const extras = Object.keys(field).filter((key) => !['key', 'name', 'type'].includes(key));
    for (const key of extras) lines.push(`     ${key}: ${JSON.stringify(field[key]).slice(0, 400)}`);
  });
  const notice = form.notice?.id ?? form.notice?.en;
  if (notice) lines.push(`  Catatan Melo: ${notice}`);
  return lines.join('\n');
}
