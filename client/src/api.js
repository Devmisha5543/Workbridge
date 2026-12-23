export async function api(url, body) {
  const isForm = body instanceof FormData;
  const headers = { Authorization: 'Bearer ' + sessionStorage.getItem('token') };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch('/api' + url, { method: body ? 'POST' : 'GET', headers,
    body: isForm ? body : body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
export async function download(id) {
  const res = await fetch(`/api/submissions/${id}/file`, { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('token') } });
  if (!res.ok) return alert('Could not download the file');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = res.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] || 'deliverable';
  a.click();
}
