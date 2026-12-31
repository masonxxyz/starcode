/** What this interface is called. The app and server it runs in are always "T3 Code". */
export const STARCODE_NAME = "Starcode";
export const T3_CODE_NAME = "T3 Code";

/** Undefined in development builds. */
export const STARCODE_VERSION: string | undefined = import.meta.env.STARCODE_VERSION || undefined;

export const STARCODE_REPOSITORY_URL = "https://github.com/masonxxyz/starcode";
export const STARCODE_ISSUES_URL = `${STARCODE_REPOSITORY_URL}/issues`;
export const T3_CODE_REPOSITORY_URL = "https://github.com/pingdotgg/t3code";
export const J3_CODE_REPOSITORY_URL = "https://github.com/jeremy-prt/j3-code";

/** The star with a prompt cut out of it. Keep it equal to starcode/brand/glyph.svg. */
export const STARCODE_GLYPH_PATH =
  "M10.05 2.4A2.3 2.3 0 0 1 13.95 2.4L16.33 6.22A1.2 1.2 0 0 0 17.06 6.76L21.43 7.83A2.3 2.3 0 0 1 22.64 11.55L19.73 14.99A1.2 1.2 0 0 0 19.45 15.85L19.78 20.34A2.3 2.3 0 0 1 16.62 22.63L12.45 20.93A1.2 1.2 0 0 0 11.55 20.93L7.38 22.63A2.3 2.3 0 0 1 4.22 20.34L4.55 15.85A1.2 1.2 0 0 0 4.27 14.99L1.36 11.55A2.3 2.3 0 0 1 2.57 7.83L6.94 6.76A1.2 1.2 0 0 0 7.67 6.22ZM10.83 8.02A1.25 1.25 0 0 0 9.07 9.78L12.18 12.9L9.07 16.02A1.25 1.25 0 0 0 10.83 17.78L14.83 13.78A1.25 1.25 0 0 0 14.83 12.02Z";

/** Where the glyph's ink sits in its 24 by 24 box. */
export const STARCODE_GLYPH_INK = { x: 0.82, y: 1.32, width: 22.36, height: 21.48 } as const;
