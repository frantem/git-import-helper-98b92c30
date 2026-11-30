/** Убирает служебную разметку Instagram-био, сохраняя слова и смысл продавца. */
export function cleanSellerAbout(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "")
    .replace(/\+?\d[\d\s().-]{8,}\d/g, "")
    .replace(/#[\p{L}\d_]+/gu, "")
    .split("\n")
    .map((line) => line
      .replace(/^\s*(?:[•●◦▪◆◇→⇒✓✔★☆*-]+\s*)+/, "")
      .replace(/\s+([,.!?;:])/g, "$1")
      .replace(/[ \t]{2,}/g, " ")
      .trim())
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
