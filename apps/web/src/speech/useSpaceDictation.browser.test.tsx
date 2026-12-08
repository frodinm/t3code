import { createRef } from "react";
import { expect, it, vi } from "vite-plus/test";
import { fakeTimers, render } from "../../test/render";
import { SPACE_DOUBLE_TAP_MS, SPACE_HOLD_MS, useSpaceDictation } from "./useSpaceDictation";

type Input = Parameters<typeof useSpaceDictation>[0];

function Probe(props: Omit<Input, "formRef" | "enabled" | "disabled">) {
  const formRef = createRef<HTMLFormElement>();
  useSpaceDictation({ ...props, enabled: true, disabled: false, formRef });
  return (
    <form ref={formRef}>
      <div data-testid="editor" contentEditable suppressContentEditableWarning tabIndex={0} />
    </form>
  );
}

const key = (type: "keydown" | "keyup", repeat = false) =>
  document
    .querySelector("[data-testid=editor]")!
    .dispatchEvent(
      new KeyboardEvent(type, { key: " ", code: "Space", bubbles: true, cancelable: true, repeat }),
    );

function actions() {
  return {
    speech: {
      available: true,
      state: { phase: "idle" as const, error: null, errorAction: null },
      stop: vi.fn(async () => {}),
    },
    startHold: vi.fn(async () => {}),
    removeTypedSpace: vi.fn(),
    submit: vi.fn(),
  };
}

it("types a space on a tap and sends on a quick second tap", async () => {
  using _timers = fakeTimers();
  const input = actions();
  await using _screen = await render(<Probe {...input} />);
  expect(key("keydown")).toBe(true);
  key("keyup");
  vi.advanceTimersByTime(SPACE_DOUBLE_TAP_MS - 50);
  expect(key("keydown")).toBe(false);
  key("keyup");
  expect(input.removeTypedSpace).toHaveBeenCalledOnce();
  expect(input.submit).toHaveBeenCalledOnce();
  expect(input.startHold).not.toHaveBeenCalled();
});

it("keeps two slow taps as typed spaces", async () => {
  using _timers = fakeTimers();
  const input = actions();
  await using _screen = await render(<Probe {...input} />);
  key("keydown");
  key("keyup");
  vi.advanceTimersByTime(SPACE_DOUBLE_TAP_MS + 50);
  expect(key("keydown")).toBe(true);
  key("keyup");
  expect(input.submit).not.toHaveBeenCalled();
});

it("records while Space is held and stops on release", async () => {
  using _timers = fakeTimers();
  const input = actions();
  await using _screen = await render(<Probe {...input} />);
  key("keydown");
  expect(key("keydown", true)).toBe(false);
  vi.advanceTimersByTime(SPACE_HOLD_MS);
  expect(input.startHold).toHaveBeenCalledOnce();
  key("keyup");
  await vi.advanceTimersByTimeAsync(0);
  expect(input.speech.stop).toHaveBeenCalledOnce();
  expect(input.submit).not.toHaveBeenCalled();
});
