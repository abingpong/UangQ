import { useCallback, useMemo, useRef, useState } from 'react';
import { Easing, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps, BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '../context/ThemeContext';
import { TourProvider } from '../context/TourContext';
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
import TransferScreen from '../screens/TransferScreen';
import BudgetsScreen from '../screens/BudgetsScreen';
import GoalsScreen from '../screens/GoalsScreen';
import DebtsScreen from '../screens/DebtsScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import RecurringScreen from '../screens/RecurringScreen';
import FeedbackScreen from '../screens/FeedbackScreen';
import type { TransactionKind } from '../lib/financeData';
import { CategoriesProvider } from '../context/CategoriesContext';

export interface DuplicateDraft {
  type: TransactionKind;
  accountId: string;
  category: string;
  amount: number;
  notes: string;
}

export type HomeStackParamList = {
  HomeMain: { tour?: number } | undefined;
  Accounts: undefined;
  TransactionsList: { accountId?: string; category?: string; kind?: TransactionKind; search?: string; at?: number } | undefined;
  /** `at` makes each capture tap a fresh request even when the form is already open. */
  TransactionForm: { transactionId?: string; capture?: CaptureChoice; receipt?: ReceiptImage; duplicateFrom?: DuplicateDraft; accountId?: string; at?: number } | undefined;
  Settings: undefined;
  Transfer: undefined;
  Budgets: undefined;
  Goals: undefined;
  Debts: undefined;
  Recurring: undefined;
  Categories: undefined;
  Feedback: undefined;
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

/** Screens every tab can open on top of itself (reached from Beranda shortcuts, Dompet and Akun). */
function toolScreens(Stack: typeof HomeStack) {
  return (
    <>
      <Stack.Screen name="Transfer" component={TransferScreen} />
      <Stack.Screen name="Budgets" component={BudgetsScreen} />
      <Stack.Screen name="Goals" component={GoalsScreen} />
      <Stack.Screen name="Debts" component={DebtsScreen} />
      <Stack.Screen name="Recurring" component={RecurringScreen} />
      <Stack.Screen name="Categories" component={CategoriesScreen} />
      <Stack.Screen name="Feedback" component={FeedbackScreen} />
    </>
  );
}

function HomeStackScreen() {
  const { colors } = useTheme();
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgScreen } }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen name="Accounts" component={AccountsScreen} />
      <HomeStack.Screen name="TransactionsList" component={TransactionsScreen} />
      <HomeStack.Screen name="TransactionForm" component={TransactionFormScreen} options={{ animation: 'slide_from_bottom' }} />
      {toolScreens(HomeStack)}
    </HomeStack.Navigator>
  );
}

function HistoryStackScreen() {
  const { colors } = useTheme();
  return (
    <HistoryStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgScreen } }}>
      <HistoryStack.Screen name="TransactionsList" component={TransactionsScreen} />
      <HistoryStack.Screen name="TransactionForm" component={TransactionFormScreen} options={{ animation: 'slide_from_bottom' }} />
      <HistoryStack.Screen name="Accounts" component={AccountsScreen} />
      {toolScreens(HistoryStack)}
    </HistoryStack.Navigator>
  );
}

function AccountStackScreen() {
  const { colors } = useTheme();
  return (
    <AccountStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgScreen } }}>
      <AccountStack.Screen name="Settings" component={SettingsScreen} />
      <AccountStack.Screen name="Accounts" component={AccountsScreen} />
      {toolScreens(AccountStack)}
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

  const choose = useCallback((choice: CaptureChoice) => {
    setFanOpen(false);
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
    sceneStyle: { backgroundColor: colors.bgScreen },
  }), [colors.bgScreen]);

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
      <CategoriesProvider>
        <MainTabContent />
      </CategoriesProvider>
    </TourProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
