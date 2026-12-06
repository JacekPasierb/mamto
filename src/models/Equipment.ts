import mongoose, {Schema} from "mongoose";

const EquipmentSpecSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {_id: false}
);

const EquipmentSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    brand: {
      type: String,
      default: "",
      trim: true,
    },

    model: {
      type: String,
      default: "",
      trim: true,
    },

    serialNumber: {
      type: String,
      default: "",
      trim: true,
    },

    /** Pasujące części i akcesoria. */
    parts: {
      type: String,
      default: "",
    },

    notes: {
      type: String,
      default: "",
    },

    specs: {
      type: [EquipmentSpecSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

if (mongoose.models.Equipment) {
  delete mongoose.models.Equipment;
}

const Equipment = mongoose.model("Equipment", EquipmentSchema);

export default Equipment;
