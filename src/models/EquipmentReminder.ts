import mongoose, {Schema} from "mongoose";

const EquipmentReminderSchema = new Schema(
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
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    lastDoneAt: {
      type: Date,
      default: null,
    },

    nextDueAt: {
      type: Date,
      required: true,
      index: true,
    },

    /** null = jednorazowy termin, bez cyklu. */
    intervalMonths: {
      type: Number,
      default: null,
    },

    notes: {
      type: String,
      default: "",
    },

    /** Po „Oznacz wykonane” — bez badge/powiadomienia, daty bez zmian. */
    reminderDismissed: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

if (mongoose.models.EquipmentReminder) {
  delete mongoose.models.EquipmentReminder;
}

const EquipmentReminder = mongoose.model(
  "EquipmentReminder",
  EquipmentReminderSchema
);

export default EquipmentReminder;
