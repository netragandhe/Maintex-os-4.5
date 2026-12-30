/**
 * Product branding configuration (N01).
 * Defaults to "PlanForge" and can be overridden via APP_PRODUCT_NAME.
 * Do NOT use this for tenant/plant names, database names, URLs, or stored plan names.
 */
export const PRODUCT_NAME = process.env.APP_PRODUCT_NAME?.trim() || "PlanForge";
