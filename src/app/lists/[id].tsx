import { ListDetailScreen } from "@/features/lists";
import { useLocalSearchParams } from "expo-router";

export default function ListDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListDetailScreen key={id} id={id} />;
}
