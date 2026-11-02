import { Tabs } from "expo-router";
import {
  House,
  ShoppingBasket,
  ArrowLeftRight,
  Clock3,
} from "lucide-react-native";
import { theme as t } from "@/components/companion/theme";
import { useSystemReducedMotion } from "@/components/companion/Motion";
export function TabsNavigator() {
  const reduced = useSystemReducedMotion();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "shift",
        tabBarActiveTintColor: t.green,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
        tabBarLabelStyle: { fontSize: 12, fontFamily: "NotoSans_500Medium" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="sales"
        options={{
          title: "Sell",
          tabBarIcon: ({ color, size }) => (
            <ShoppingBasket color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: "Services",
          tabBarIcon: ({ color, size }) => (
            <ArrowLeftRight color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: "Activity",
          tabBarIcon: ({ color, size }) => <Clock3 color={color} size={size} />,
        }}
      />
      {["inventory", "vendors", "stats"].map((name) => (
        <Tabs.Screen key={name} name={name} options={{ href: null }} />
      ))}
    </Tabs>
  );
}
