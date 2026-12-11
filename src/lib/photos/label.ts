/** Text printed over every photo a person views: their name and the code hidden in the picture. */
export function watermarkLabel(name: string | null, code: string): string {
  const clean = [...(name ?? '').trim()].slice(0, 24).join('');
  return clean ? `${clean} · ${code}` : code;
}
