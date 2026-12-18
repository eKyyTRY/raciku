/** Read a request body without buffering more than the configured byte limit. */
export async function readLimitedBodyText(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  if (!request.body) return "";

  const limit = Math.max(0, Math.floor(maxBytes));
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let result = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > limit) {
        await reader.cancel();
        return null;
      }
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}
