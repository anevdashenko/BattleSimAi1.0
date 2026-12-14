/**
 * Display depth layers. Screens draw at `screen`; each open modal stacks `modalStep` above the previous one.
 */
export const DEPTH = {
  screen: 0,
  modal: 1000,
  modalStep: 100,
} as const;
