import { useCallback, useMemo, useRef, useState } from 'react';
import { Easing, Platform, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps, BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '../context/ThemeContext';
import { TourProvider } from '../context/TourContext';
import { pickWebReceiptImage } from '../lib/capture';
import type { ReceiptImage } from '../lib/capture';
import type { CaptureChoice } from '../components/CaptureSheet';
import AnimatedTabBar from '../components/AnimatedTabBar';
import CaptureFan from '../components/CaptureFan';
import DashboardTour from '../components/DashboardTour';
import HomeScreen from '../screens/HomeScreen';
import ReportScreen from '../screens/ReportScreen';
import AccountsScreen from '../screens/AccountsScreen';
import TransactionsScreen from '../screens/TransactionsScreen';
import TransactionFormScreen from '../screens/TransactionFormScreen';
import SettingsScreen from '../screens/SettingsScreen';

export type HomeStackParamList = {
  HomeMain: { tour?: number } | undefined;
  Accounts: undefined;
  TransactionsList: undefined;
  /** `at` makes each capture tap a fresh request even when the form is already open. */
  TransactionForm: { transactionId?: string; capture?: CaptureChoice; receipt?: ReceiptImage; at?: number } | undefined;
  Settings: undefined;
};

export type MainTabParamList = {
  Beranda: NavigatorScreenParams<HomeStackParamList> | undefined;
  Riwayat: NavigatorScreenParams<HomeStackParamList> | undefined;
  Catat: undefined;
  Laporan: undefined;
  Akun: NavigatorScreenParams<HomeStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const HistoryStack = createNativeStackNavigator<HomeStackParamList>();
const AccountStack = createNativeStackNavigator<HomeStackParamList>();

function HomeStackScreen() {
  const { colors } = useTheme();
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgPrimary } }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen name="Accounts" component={AccountsScreen} />
      <HomeStack.Screen name="TransactionsList" component={TransactionsScreen} />
      <HomeStack.Screen name="TransactionForm" component={TransactionFormScreen} options={{ animation: 'slide_from_bottom' }} />
    </HomeStack.Navigator>
  );
}

function HistoryStackScreen() {
  const { colors } = useTheme();
  return (
    <HistoryStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgPrimary } }}>
      <HistoryStack.Screen name="TransactionsList" component={TransactionsScreen} />
      <HistoryStack.Screen name="TransactionForm" component={TransactionFormScreen} options={{ animation: 'slide_from_bottom' }} />
      <HistoryStack.Screen name="Accounts" component={AccountsScreen} />
    </HistoryStack.Navigator>
  );
}

function AccountStackScreen() {
  const { colors } = useTheme();
  return (
    <AccountStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgPrimary } }}>
      <AccountStack.Screen name="Settings" component={SettingsScreen} />
      <AccountStack.Screen name="Accounts" component={AccountsScreen} />
    </AccountStack.Navigator>
  );
}

function EmptyScreen() { return null; }

function MainTabContent() {
  const { colors } = useTheme();
  const [fanOpen, setFanOpen] = useState(false);
  const tabs = useRef<BottomTabNavigationProp<MainTabParamList> | null>(null);
  const containerRef = useRef<View | null>(null);

  const closeFan = useCallback(() => setFanOpen(false), []);
  const toggleFan = useCallback(() => setFanOpen((open) => !open), []);

  const choose = useCallback(async (choice: CaptureChoice) => {
    setFanOpen(false);
    if (choice === 'receipt' && Platform.OS === 'web') {
      const receipt = await pickWebReceiptImage().catch(() => null);
      if (!receipt) return;
      tabs.current?.navigate('Beranda', {
        screen: 'TransactionForm',
        params: { capture: 'receipt', receipt, at: Date.now() },
        initial: false,
      });
      return;
    }
    tabs.current?.navigate('Beranda', {
      screen: 'TransactionForm',
      params: { capture: choice, at: Date.now() },
      initial: false,
    });
  }, []);

  const screenOptions = useMemo(() => ({
    headerShown: false,
    animation: 'shift' as const,
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: 240, easing: Easing.out(Easing.cubic) },
    },
    sceneStyle: { backgroundColor: colors.bgPrimary },
  }), [colors.bgPrimary]);

  const renderTabBar = useCallback((props: BottomTabBarProps) => {
    tabs.current = props.navigation as unknown as BottomTabNavigationProp<MainTabParamList>;
    return <AnimatedTabBar {...props} fanOpen={fanOpen} onToggleFan={toggleFan} />;
  }, [fanOpen, toggleFan]);

  return (
    <View ref={containerRef} collapsable={false} style={styles.root}>
      <Tab.Navigator tabBar={renderTabBar} screenOptions={screenOptions}>
        <Tab.Screen name="Beranda" component={HomeStackScreen} />
        <Tab.Screen name="Riwayat" component={HistoryStackScreen} />
        <Tab.Screen name="Catat" component={EmptyScreen} />
        <Tab.Screen name="Laporan" component={ReportScreen} />
        <Tab.Screen name="Akun" component={AccountStackScreen} />
      </Tab.Navigator>
      <CaptureFan visible={fanOpen} onClose={closeFan} onChoose={choose} />
      <DashboardTour containerRef={containerRef} />
    </View>
  );
}

export default function MainTabNavigator() {
  return (
    <TourProvider>
      <MainTabContent />
    </TourProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
