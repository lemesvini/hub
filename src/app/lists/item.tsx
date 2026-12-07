import { ItemEditScreen } from "@/features/lists";
import { useLocalSearchParams } from "expo-router";

export default function ItemEditRoute() {
  const { list, item } = useLocalSearchParams<{ list: string; item: string }>();
  return <ItemEditScreen key={`${list}/${item}`} listId={list} itemId={item} />;
}
