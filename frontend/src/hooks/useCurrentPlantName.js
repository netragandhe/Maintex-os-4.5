import { useMasterData } from "../context/MasterDataContext";
import { useRole } from "../context/RoleContext";

// Real plant name of the logged-in user (tenant data), never a hardcoded sample name.
export function useCurrentPlantName() {
  const { plants = [] } = useMasterData() || {};
  const { currentRole } = useRole() || {};
  const plantId = currentRole?.user?.plantId;
  const plant = (plantId && plants.find((p) => p.id === plantId)) || (plants.length === 1 ? plants[0] : null);
  return plant?.name || "";
}
