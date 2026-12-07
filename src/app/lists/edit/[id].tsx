import { ListEditScreen } from "@/features/lists";
import { useLocalSearchParams } from "expo-router";

export default function ListEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListEditScreen key={id} id={id} />;
}
