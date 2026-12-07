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

    /** ready = jest lista, empty = PDF bez takich czynności, failed = odczyt się nie udał. */
    maintenanceStatus: {
      type: String,
      enum: ["ready", "empty", "failed", null],
      default: null,
    },

    maintenanceVersion: {
      type: Number,
      default: null,
    },

    maintenanceItems: {
      type: [
        new Schema(
          {
            action: {type: String, required: true},
            timing: {type: String, default: ""},
            page: {type: Number, default: null},
            source: {type: String, default: ""},
            supply: {
              type: new Schema(
                {
                  type: {type: String, default: ""},
                  spec: {type: String, default: ""},
                  amount: {type: String, default: ""},
                  unspecifiedSalt: {type: Boolean, default: false},
                },
                {_id: false}
              ),
              default: null,
            },
          },
          {_id: false}
        ),
      ],
      default: [],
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
