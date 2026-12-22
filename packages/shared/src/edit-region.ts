/** The box a customer draws on a picture, as shares (0 to 1) of its width and height. */
export interface EditRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The shortest side of a box, as a share of the picture: smaller is a slip of the mouse. */
export const MIN_REGION_SIDE = 0.03;
