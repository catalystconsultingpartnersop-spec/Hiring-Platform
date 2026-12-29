// Small tells that a form was filled in by a bot, not a person.
export const hasLink = (s: string | null | undefined) => /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|io|co|info|biz|xyz|top)\//i.test(s ?? "");

// A number someone can actually be called on: 10 to 15 digits.
export const realPhone = (s: string | null | undefined) => {
  const d = (s ?? "").replace(/\D/g, "");
  return d.length >= 10 && d.length <= 15;
};
