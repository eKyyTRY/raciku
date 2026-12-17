"use client";

import { useId, type ComponentProps } from "react";
import { limitBusinessStory, STORY_MAX_CHARS, STORY_MAX_WORDS } from "@/lib/business-story";

type Props = Omit<ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string;
  onChange: (text: string) => void;
};

export function BusinessStoryInput({ value, onChange, ...props }: Props) {
  const counterId = useId();
  const { words } = limitBusinessStory(value);
  const atLimit = words >= STORY_MAX_WORDS || value.length >= STORY_MAX_CHARS;

  return (
    <>
      <textarea
        {...props}
        aria-describedby={counterId}
        maxLength={STORY_MAX_CHARS}
        value={value}
        onChange={(event) => onChange(limitBusinessStory(event.target.value).text)}
      />
      <span
        id={counterId}
        className={`mt-1 flex flex-wrap justify-between gap-x-2 text-xs tabular-nums ${atLimit ? "font-semibold text-brand-deep" : "text-muted"}`}
      >
        <span role="status">{atLimit ? "Batas tercapai" : ""}</span>
        <span>{words}/{STORY_MAX_WORDS} kata · {value.length}/{STORY_MAX_CHARS} karakter</span>
      </span>
    </>
  );
}
