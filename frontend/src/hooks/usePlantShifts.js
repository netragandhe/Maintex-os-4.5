import { useState, useEffect } from "react";
import masterDataService from "../services/masterDataService";
import { useRole } from "../context/RoleContext";
import { normalizeShiftsResponse, getCurrentShift } from "../utils/shiftHelper";

export function usePlantShifts(overridePlantId) {
  const { currentRole } = useRole() || {};
  const plantId = overridePlantId || currentRole?.user?.plantId || "";

  const [shifts, setShifts] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [plantTimezone, setPlantTimezone] = useState("");
  const [shiftsLoaded, setShiftsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      masterDataService.getPlants(),
      masterDataService.getShifts(plantId || undefined),
    ]).then(([plantsRes, shiftsRes]) => {
      if (cancelled) return;
      const plantsList =
        plantsRes.status === "fulfilled"
          ? Array.isArray(plantsRes.value)
            ? plantsRes.value
            : Array.isArray(plantsRes.value?.data)
              ? plantsRes.value.data
              : []
          : [];
      const userPlant =
        plantsList.find((p) => p.id === plantId || p.plantId === plantId) ||
        plantsList[0] ||
        null;
      const tz = userPlant?.timezone || "";
      setPlantTimezone(tz);

      const normalized =
        shiftsRes.status === "fulfilled" ? normalizeShiftsResponse(shiftsRes.value) : [];
      setShifts(normalized);
      setCurrentShift(normalized.length > 0 ? getCurrentShift(normalized, tz) : null);
      setShiftsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [plantId]);

  return { shifts, currentShift, plantTimezone, shiftsLoaded };
}
