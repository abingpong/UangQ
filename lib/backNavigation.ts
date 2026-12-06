export interface NavStateLike {
  index?: number;
  routes?: Array<{ name: string; state?: NavStateLike }>;
}

export type HardwareBackAction = 'go_back' | 'go_home_tab' | 'confirm_exit';

/**
 * Resolves what the device's hardware Back button should do from any nested tab or stack state:
 * - If inside a nested screen (or secondary root stack screen), go back one screen.
 * - If on the root of a secondary tab (Riwayat, Laporan, Akun), return to the Beranda tab first.
 * - Only when at the root screen (Beranda / HomeMain, Login, Intro, Setup), confirm exit.
 */
export function resolveHardwareBackAction(state: NavStateLike | undefined): HardwareBackAction {
  if (!state?.routes?.length) return 'confirm_exit';

  const rootIndex = typeof state.index === 'number' ? state.index : 0;
  if (rootIndex > 0) return 'go_back';

  const rootRoute = state.routes[rootIndex];
  const tabRoutes = rootRoute?.state?.routes;
  if (!tabRoutes?.length) return 'confirm_exit';

  const tabState = rootRoute.state!;
  const tabIndex = typeof tabState.index === 'number' ? tabState.index : 0;
  const activeTab = tabRoutes[tabIndex];

  if (!activeTab) return 'confirm_exit';

  if (activeTab.state?.routes?.length) {
    const stackIndex = typeof activeTab.state.index === 'number' ? activeTab.state.index : 0;
    if (stackIndex > 0) return 'go_back';
  }

  if (rootRoute.name === 'Main' && activeTab.name !== 'Beranda') {
    return 'go_home_tab';
  }

  return 'confirm_exit';
}
