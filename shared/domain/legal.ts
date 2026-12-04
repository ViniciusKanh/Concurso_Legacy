/** Regras de exibição dos dados do controlador (LGPD), usadas na política e na prévia do painel. */
/** Documento exibido na Política de Privacidade conforme a escolha do controlador. */
export function displayDocument(doc: string, mode: string): string | null {
  if (!doc || mode === 'none') return null;
  const isCpf = doc.length === 11;
  const fmt = isCpf
    ? `${doc.slice(0, 3)}.${doc.slice(3, 6)}.${doc.slice(6, 9)}-${doc.slice(9)}`
    : `${doc.slice(0, 2)}.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-${doc.slice(12)}`;
  if (mode === 'full') return `${isCpf ? 'CPF' : 'CNPJ'} ${fmt}`;
  // mascarado: mantém só os 3 primeiros e os 2 últimos dígitos
  return `${isCpf ? 'CPF' : 'CNPJ'} ${fmt.replace(/\d/g, (d, i: number) => (i < 3 || i >= fmt.length - 2 ? d : '•'))}`;
}
