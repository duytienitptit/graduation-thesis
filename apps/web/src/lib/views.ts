/** The design has a logo, so its close-up shows the logo; otherwise it shows the print. */
export const hasLogo = (answers?: Record<string, unknown> | null) => answers?.has_logo === 'yes';

/** The third required view's name, the same on every screen. */
export const closeUpLabel = (logo: boolean) => (logo ? 'Cận logo' : 'Cận hình in');

export function viewLabel(view: { type: string; description?: string | null }, logo: boolean) {
  switch (view.type) {
    case 'FRONT':
      return 'Mặt trước';
    case 'BACK':
      return 'Mặt sau';
    case 'CLOSE_UP':
      return closeUpLabel(logo);
    default:
      return view.description ?? 'Góc thêm';
  }
}
