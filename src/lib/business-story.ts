export const STORY_MAX_WORDS = 100;
export const STORY_MAX_CHARS = 600;

export function limitBusinessStory(value: string) {
  const text = value.slice(0, STORY_MAX_CHARS);
  let words = 0;
  for (const match of text.matchAll(/\S+/g)) {
    if (words === STORY_MAX_WORDS) {
      return { text: text.slice(0, match.index).trimEnd(), words };
    }
    words++;
  }
  return { text, words };
}
