import { fireEvent, render, screen } from "@testing-library/react";
import { Layers } from "lucide-react";
import { expect, test, vi } from "vitest";

import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

test("renders LoadingState in compact and full modes", () => {
  const { rerender } = render(<LoadingState compact label="Checking…" />);
  expect(screen.getByRole("status").textContent).toContain("Checking…");

  rerender(<LoadingState label="Loading workspace" description="Please wait" />);
  expect(screen.getByText("Loading workspace")).toBeTruthy();
  expect(screen.getByText("Please wait")).toBeTruthy();
});

test("renders EmptyState with title, description, and actions", () => {
  render(
    <EmptyState
      icon={Layers}
      title="Empty view"
      description="Nothing here yet."
      actions={<button type="button">Action</button>}
    />,
  );
  expect(screen.getByRole("heading", { name: "Empty view" })).toBeTruthy();
  expect(screen.getByText("Nothing here yet.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Action" })).toBeTruthy();
});

test("renders ErrorState with code and retry callback", () => {
  const onRetry = vi.fn();
  render(
    <ErrorState
      title="Failed"
      message="Connection lost"
      code="IO"
      onRetry={onRetry}
      retryLabel="Retry now"
    />,
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByText("IO")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry now" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
