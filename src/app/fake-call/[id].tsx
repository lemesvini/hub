import { CallerEditScreen } from "@/features/fake-call";
import { useLocalSearchParams } from "expo-router";

export default function CallerEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CallerEditScreen key={id} id={id} />;
}
