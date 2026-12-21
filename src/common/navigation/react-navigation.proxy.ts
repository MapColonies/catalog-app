// Single import point for @react-navigation/*. No other file should import from those packages directly.
export {
  DefaultTheme,
  NavigationIndependentTree,
  NavigationContainer,
} from '@react-navigation/native';
export type { RouteProp } from '@react-navigation/native';
export { createStackNavigator } from '@react-navigation/stack';
export type { StackHeaderProps, StackScreenProps } from '@react-navigation/stack';
