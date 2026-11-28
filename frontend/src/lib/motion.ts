export const CALM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const calmSectionTransition = {
  initial: { opacity: 0.95, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: CALM_EASE },
};

export const subtleTap = {
  whileTap: { scale: 0.98 },
};
