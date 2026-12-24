import apiClient from "./apiClient";

const enc = (val) => encodeURIComponent(String(val || "").trim());

export const masterDataService = {
  // 1. Companies & Legal Entities
  async getCompanies() {
    return apiClient.get("/master-data/companies");
  },

  async createCompany(companyData) {
    return apiClient.post("/master-data/companies", companyData);
  },

  async updateCompany(id, companyData) {
    return apiClient.put(`/master-data/companies/${enc(id)}`, companyData);
  },

  async deleteCompany(id) {
    return apiClient.delete(`/master-data/companies/${enc(id)}`);
  },

  // 2. Plants & Sites
  async getPlants() {
    return apiClient.get("/master-data/plants");
  },

  async createPlant(plantData) {
    return apiClient.post("/master-data/plants", plantData);
  },

  async updatePlant(id, plantData) {
    return apiClient.put(`/master-data/plants/${enc(id)}`, plantData);
  },

  async deletePlant(id) {
    return apiClient.delete(`/master-data/plants/${enc(id)}`);
  },

  // 3. Departments
  async getDepartments(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/departments${query}`);
  },

  async createDepartment(deptData) {
    return apiClient.post("/master-data/departments", deptData);
  },

  async updateDepartment(id, deptData) {
    return apiClient.put(`/master-data/departments/${enc(id)}`, deptData);
  },

  async deleteDepartment(id) {
    return apiClient.delete(`/master-data/departments/${enc(id)}`);
  },

  // 3.5 Shifts
  async getShifts(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/shifts${query}`);
  },

  async createShift(shiftData) {
    return apiClient.post("/master-data/shifts", shiftData);
  },

  async updateShift(id, shiftData) {
    return apiClient.put(`/master-data/shifts/${enc(id)}`, shiftData);
  },

  async deleteShift(id) {
    return apiClient.delete(`/master-data/shifts/${enc(id)}`);
  },

  // 4. Production Lines
  async getLines(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/lines${query}`);
  },

  async createLine(lineData) {
    return apiClient.post("/master-data/lines", lineData);
  },

  async updateLine(id, lineData) {
    return apiClient.put(`/master-data/lines/${enc(id)}`, lineData);
  },

  async deleteLine(id) {
    return apiClient.delete(`/master-data/lines/${enc(id)}`);
  },

  // 5. Work Centers & Machine Cells
  async getWorkCenters(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/work-centers${query}`);
  },

  async createWorkCenter(wcData) {
    return apiClient.post("/master-data/work-centers", wcData);
  },

  async updateWorkCenter(id, wcData) {
    return apiClient.put(`/master-data/work-centers/${enc(id)}`, wcData);
  },

  async deleteWorkCenter(id) {
    return apiClient.delete(`/master-data/work-centers/${enc(id)}`);
  },

  // 6. Standard Operations
  async getOperations(department) {
    const query = department && department !== "ALL" ? `?department=${enc(department)}` : "";
    return apiClient.get(`/master-data/operations${query}`);
  },

  async createOperation(opData) {
    return apiClient.post("/master-data/operations", opData);
  },

  async updateOperation(id, opData) {
    return apiClient.put(`/master-data/operations/${enc(id)}`, opData);
  },

  async deleteOperation(id) {
    return apiClient.delete(`/master-data/operations/${enc(id)}`);
  },

  // 7. Routings Master
  async getRoutings() {
    return apiClient.get("/master-data/routings");
  },

  async getRoutingById(id) {
    return apiClient.get(`/master-data/routings/${enc(id)}`);
  },

  async createRouting(rtgData) {
    return apiClient.post("/master-data/routings", rtgData);
  },

  async updateRouting(id, rtgData) {
    return apiClient.put(`/master-data/routings/${enc(id)}`, rtgData);
  },

  async updateRoutingStatus(id, statusData) {
    return apiClient.patch(`/master-data/routings/${enc(id)}/status`, statusData);
  },

  async deleteRouting(id) {
    return apiClient.delete(`/master-data/routings/${enc(id)}`);
  },

  // 8. Product Families
  async getProductFamilies() {
    return apiClient.get("/master-data/product-families");
  },

  async createProductFamily(familyData) {
    return apiClient.post("/master-data/product-families", familyData);
  },

  async updateProductFamily(id, familyData) {
    return apiClient.put(`/master-data/product-families/${enc(id)}`, familyData);
  },

  async deleteProductFamily(id) {
    return apiClient.delete(`/master-data/product-families/${enc(id)}`);
  },

  // 9. Units of Measure (UOM)
  async getUoms() {
    return apiClient.get("/master-data/uoms");
  },

  async createUom(uomData) {
    return apiClient.post("/master-data/uoms", uomData);
  },

  async updateUom(id, uomData) {
    return apiClient.put(`/master-data/uoms/${enc(id)}`, uomData);
  },

  async deleteUom(id) {
    return apiClient.delete(`/master-data/uoms/${enc(id)}`);
  },

  // 10. Packaging & Pack Configurations
  async getPackConfigs() {
    return apiClient.get("/master-data/pack-configs");
  },

  async createPackConfig(packData) {
    return apiClient.post("/master-data/pack-configs", packData);
  },

  async updatePackConfig(id, packData) {
    return apiClient.put(`/master-data/pack-configs/${enc(id)}`, packData);
  },

  async deletePackConfig(id) {
    return apiClient.delete(`/master-data/pack-configs/${enc(id)}`);
  },

  // 11. Line Targets
  async getLineTargets() {
    return apiClient.get("/master-data/line-targets");
  },

  async createLineTarget(targetData) {
    return apiClient.post("/master-data/line-targets", targetData);
  },

  async updateLineTarget(id, targetData) {
    return apiClient.put(`/master-data/line-targets/${enc(id)}`, targetData);
  },

  async deleteLineTarget(id) {
    return apiClient.delete(`/master-data/line-targets/${enc(id)}`);
  },

  // 12. Changeover Matrix
  async getChangeoverRules() {
    return apiClient.get("/master-data/changeover-matrix");
  },

  async createChangeoverRule(ruleData) {
    return apiClient.post("/master-data/changeover-matrix", ruleData);
  },

  async updateChangeoverRule(id, ruleData) {
    return apiClient.put(`/master-data/changeover-matrix/${enc(id)}`, ruleData);
  },

  async deleteChangeoverRule(id) {
    return apiClient.delete(`/master-data/changeover-matrix/${enc(id)}`);
  },

  // 13. Sanitation & Allergens
  async getSanitationClasses() {
    return apiClient.get("/master-data/sanitation-classes");
  },

  async createSanitationClass(sanData) {
    return apiClient.post("/master-data/sanitation-classes", sanData);
  },

  async updateSanitationClass(id, sanData) {
    return apiClient.put(`/master-data/sanitation-classes/${enc(id)}`, sanData);
  },

  async deleteSanitationClass(id) {
    return apiClient.delete(`/master-data/sanitation-classes/${enc(id)}`);
  },

  async getAllergenRules() {
    return apiClient.get("/master-data/allergen-rules");
  },

  async createAllergenRule(allergenData) {
    return apiClient.post("/master-data/allergen-rules", allergenData);
  },

  async updateAllergenRule(id, allergenData) {
    return apiClient.put(`/master-data/allergen-rules/${enc(id)}`, allergenData);
  },

  async deleteAllergenRule(id) {
    return apiClient.delete(`/master-data/allergen-rules/${enc(id)}`);
  },

  // 14. SKUs, BOMs, Assets, Staff, Specs
  async getSkus() {
    return apiClient.get("/master-data/skus");
  },

  async createSku(skuData) {
    return apiClient.post("/master-data/skus", skuData);
  },

  async updateSku(id, skuData) {
    return apiClient.put(`/master-data/skus/${enc(id)}`, skuData);
  },

  async deleteSku(id) {
    return apiClient.delete(`/master-data/skus/${enc(id)}`);
  },


  async getBoms() {
    return apiClient.get("/master-data/boms");
  },

  async createBom(bomData) {
    return apiClient.post("/master-data/boms", bomData);
  },

  async updateBom(id, bomData) {
    return apiClient.put(`/master-data/boms/${enc(id)}`, bomData);
  },

  async deleteBom(id) {
    return apiClient.delete(`/master-data/boms/${enc(id)}`);
  },

  async getAssetTypes() {
    return apiClient.get("/master-data/asset-types");
  },

  async createAssetType(data) {
    return apiClient.post("/master-data/asset-types", data);
  },

  async deleteAssetType(id) {
    return apiClient.delete(`/master-data/asset-types/${enc(id)}`);
  },

  async getCriticalityLevels() {
    return apiClient.get("/master-data/criticality-levels");
  },

  async createCriticalityLevel(data) {
    return apiClient.post("/master-data/criticality-levels", data);
  },

  async deleteCriticalityLevel(id) {
    return apiClient.delete(`/master-data/criticality-levels/${enc(id)}`);
  },

  // 13. Assets & Machine Capability
  async getAssets(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/assets${query}`);
  },

  async createAsset(assetData) {
    return apiClient.post("/master-data/assets", assetData);
  },

  async updateAsset(id, assetData) {
    return apiClient.put(`/master-data/assets/${enc(id)}`, assetData);
  },

  async deleteAsset(id) {
    return apiClient.delete(`/master-data/assets/${enc(id)}`);
  },

  async getAssetDetails(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/asset-details${query}`);
  },

  async getStaff(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/staff${query}`);
  },

  async createEmployee(data) {
    return apiClient.post("/master-data/staff", data);
  },

  async createStaff(data) {
    return apiClient.post("/master-data/staff", data);
  },

  async updateEmployee(id, data) {
    return apiClient.put(`/master-data/staff/${enc(id)}`, data);
  },

  async updateStaff(id, data) {
    return apiClient.put(`/master-data/staff/${enc(id)}`, data);
  },

  async deleteEmployee(id) {
    return apiClient.delete(`/master-data/staff/${enc(id)}`);
  },

  async deleteStaff(id) {
    return apiClient.delete(`/master-data/staff/${enc(id)}`);
  },

  // 14. Quality Specifications & Parameter Master
  async getQualitySpecs() {
    return apiClient.get("/master-data/quality-specs");
  },

  async createQualitySpec(specData) {
    return apiClient.post("/master-data/quality-specs", specData);
  },

  async updateQualitySpec(id, specData) {
    return apiClient.put(`/master-data/quality-specs/${enc(id)}`, specData);
  },

  async deleteQualitySpec(id) {
    return apiClient.delete(`/master-data/quality-specs/${enc(id)}`);
  },

  // 15. Labour Standards
  async getLabourStandards() {
    return apiClient.get("/master-data/labour-standards");
  },

  async createLabourStandard(data) {
    return apiClient.post("/master-data/labour-standards", data);
  },

  async updateLabourStandard(id, data) {
    return apiClient.put(`/master-data/labour-standards/${enc(id)}`, data);
  },

  async deleteLabourStandard(id) {
    return apiClient.delete(`/master-data/labour-standards/${enc(id)}`);
  },

  // 16. HACCP CCP Limits
  async getCCPLimits() {
    return apiClient.get("/master-data/ccp-limits");
  },

  async createCCPLimit(data) {
    return apiClient.post("/master-data/ccp-limits", data);
  },

  async updateCCPLimit(id, data) {
    return apiClient.put(`/master-data/ccp-limits/${enc(id)}`, data);
  },

  async deleteCCPLimit(id) {
    return apiClient.delete(`/master-data/ccp-limits/${enc(id)}`);
  },

  // 17. Storage Resources & Warehouse Locations
  async getStorageResources(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/storage-resources${query}`);
  },

  async createStorageResource(data) {
    return apiClient.post("/master-data/storage-resources", data);
  },

  async updateStorageResource(id, data) {
    return apiClient.put(`/master-data/storage-resources/${enc(id)}`, data);
  },

  async deleteStorageResource(id) {
    return apiClient.delete(`/master-data/storage-resources/${enc(id)}`);
  },

  // 18. Storage Types Master
  async getStorageTypes() {
    return apiClient.get("/master-data/storage-types");
  },

  async createStorageType(data) {
    return apiClient.post("/master-data/storage-types", data);
  },

  async updateStorageType(id, data) {
    return apiClient.put(`/master-data/storage-types/${enc(id)}`, data);
  },

  async deleteStorageType(id) {
    return apiClient.delete(`/master-data/storage-types/${enc(id)}`);
  },

  // 19. Asset Categories & Machine Types Master
  async getAssetTypes() {
    return apiClient.get("/master-data/asset-types");
  },

  async createAssetType(data) {
    return apiClient.post("/master-data/asset-types", data);
  },

  async updateAssetType(id, data) {
    return apiClient.put(`/master-data/asset-types/${enc(id)}`, data);
  },

  async deleteAssetType(id) {
    return apiClient.delete(`/master-data/asset-types/${enc(id)}`);
  },


  // 17. Employee Skills & Qualifications Matrix
  async getEmployeeSkills(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/employee-skills${query}`);
  },

  async createEmployeeSkill(data) {
    return apiClient.post("/master-data/employee-skills", data);
  },

  async updateEmployeeSkill(id, data) {
    return apiClient.put(`/master-data/employee-skills/${enc(id)}`, data);
  },

  async deleteEmployeeSkill(id) {
    return apiClient.delete(`/master-data/employee-skills/${enc(id)}`);
  },

  // Aliases for Employee Master / Skills
  async getEmployees(plantId) {
    return this.getEmployeeSkills(plantId);
  },

  async createEmployee(data) {
    return this.createEmployeeSkill(data);
  },

  async updateEmployee(id, data) {
    return this.updateEmployeeSkill(id, data);
  },

  async deleteEmployee(id) {
    return this.deleteEmployeeSkill(id);
  },

  // 17. Deviation Categories Master (Stored in DB: public.tenants.settings)
  async getDeviationCategories() {
    return apiClient.get("/quality/deviation-categories");
  },

  async saveDeviationCategory(data) {
    return apiClient.post("/quality/deviation-categories", data);
  },

  async deleteDeviationCategory(id) {
    return apiClient.delete(`/quality/deviation-categories/${enc(id)}`);
  },

  // 18. Storage Resources & Warehouse Master
  async getStorageResources(plantId) {
    const query = plantId && plantId !== "ALL" ? `?plantId=${enc(plantId)}` : "";
    return apiClient.get(`/master-data/storage-resources${query}`);
  },

  async createStorageResource(data) {
    return apiClient.post("/master-data/storage-resources", data);
  },

  async updateStorageResource(id, data) {
    return apiClient.put(`/master-data/storage-resources/${enc(id)}`, data);
  },

  async deleteStorageResource(id) {
    return apiClient.delete(`/master-data/storage-resources/${enc(id)}`);
  },

  // 19. Storage Types Master
  async getStorageTypes() {
    return apiClient.get("/master-data/storage-types");
  },

  async createStorageType(data) {
    return apiClient.post("/master-data/storage-types", data);
  },

  async updateStorageType(id, data) {
    return apiClient.put(`/master-data/storage-types/${enc(id)}`, data);
  },

  async deleteStorageType(id) {
    return apiClient.delete(`/master-data/storage-types/${enc(id)}`);
  },
};

export default masterDataService;

