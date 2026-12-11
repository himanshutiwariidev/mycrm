import { FIELD_TYPES } from "../fieldDefinitions";

// "Other" — for anything not covered by the categories above. Each slot is
// named by the person filling the contract: whatever they type in "Service
// Name" becomes the package's title (see `labelField` in the wizard reducer),
// so it reads correctly in the scope, summary, deliverables and tasks.
// The id matches the backend's existing "otherServices" bucket
// (backend/utils/pricingHelpers.js SERVICE_CATEGORY_LABELS).

const OTHER_FIELDS = [
  { name: "serviceName", type: FIELD_TYPES.TEXT, label: "Service Name", required: true, placeholder: "e.g. Packaging Design" },
  { name: "description", type: FIELD_TYPES.TEXTAREA, label: "What's included" },
  { name: "quantity", type: FIELD_TYPES.NUMBER, label: "Quantity", min: 0 },
  { name: "notes", type: FIELD_TYPES.TEXTAREA, label: "Notes" },
];

const SLOTS = 3;

export const otherServicesConfig = {
  id: "otherServices",
  label: "Other Services",
  icon: "CirclePlus",
  description: "Any service not listed above — name it yourself.",
  kind: "flat-list",
  items: Array.from({ length: SLOTS }, (_, i) => ({
    id: `other-${i + 1}`,
    label: `Other Service ${i + 1}`,
    labelField: "serviceName",
    fields: OTHER_FIELDS,
    commonFields: true,
    pricing: { basis: "flat", defaultUnitPrice: 0 },
  })),
};
