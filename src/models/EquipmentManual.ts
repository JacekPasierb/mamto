import mongoose, {Schema} from "mongoose";

const EquipmentManualSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },

    equipmentId: {
      type: Schema.Types.ObjectId,
      ref: "Equipment",
      required: true,
      unique: true,
      index: true,
    },

    fileName: {
      type: String,
      required: true,
      trim: true,
    },

    mimeType: {
      type: String,
      required: true,
    },

    size: {
      type: Number,
      required: true,
    },

    /** Plik w GridFS. Puste przy starszych instrukcjach trzymanych w data. */
    fileId: {
      type: Schema.Types.ObjectId,
      default: null,
    },

    data: {
      type: Buffer,
      required: false,
    },
  },
  {
    timestamps: true,
  }
);

if (mongoose.models.EquipmentManual) {
  delete mongoose.models.EquipmentManual;
}

const EquipmentManual = mongoose.model("EquipmentManual", EquipmentManualSchema);

export default EquipmentManual;
