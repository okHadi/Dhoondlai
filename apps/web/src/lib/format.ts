export function formatPrice(value: number | null, currency = "PKR") {
  if (value === null) return "Call for price";
  const amount = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(value);
  return currency === "PKR" ? `Rs ${amount}` : `${currency} ${amount}`;
}

export function formatRelativeDate(value: string | null) {
  if (!value) return "Never checked";
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.round(elapsed / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function categoryLabel(value: string) {
  return value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
