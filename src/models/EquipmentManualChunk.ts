import mongoose, {Schema} from "mongoose";

const EquipmentManualChunkSchema = new Schema(
  {
    uploadId: {
      type: String,
      required: true,
    },

    userId: {
      type: String,
      required: true,
      index: true,
    },

    equipmentId: {
      type: Schema.Types.ObjectId,
      ref: "Equipment",
      required: true,
    },

    index: {
      type: Number,
      required: true,
    },

    total: {
      type: Number,
      required: true,
    },

    fileSize: {
      type: Number,
      required: true,
    },

    fileName: {
      type: String,
      required: true,
    },

    data: {
      type: Buffer,
      required: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
      expires: 60 * 60,
    },
  },
  {timestamps: false}
);

EquipmentManualChunkSchema.index({uploadId: 1, index: 1}, {unique: true});

if (mongoose.models.EquipmentManualChunk) {
  delete mongoose.models.EquipmentManualChunk;
}

const EquipmentManualChunk = mongoose.model(
  "EquipmentManualChunk",
  EquipmentManualChunkSchema
);

export default EquipmentManualChunk;
