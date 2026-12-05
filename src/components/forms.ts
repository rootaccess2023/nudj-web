/**
 * After a failed submit: move focus to the first field marked aria-invalid, so keyboard and
 * screen-reader users land on the problem. Call it after the error state has rendered.
 */
export function focusFirstInvalid(root: ParentNode | null = document) {
  requestAnimationFrame(() => root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
