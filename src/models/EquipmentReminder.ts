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

    /** null = jednorazowy termin, bez cyklu. Ustawiane albo miesiące, albo tygodnie. */
    intervalMonths: {
      type: Number,
      default: null,
    },

    intervalWeeks: {
      type: Number,
      default: null,
    },

    notes: {
      type: String,
      default: "",
    },

    /** Jednorazowy termin: po „Oznacz wykonane” znika z pulpitu, data bez zmian. Cykl przesuwa następny termin. */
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
