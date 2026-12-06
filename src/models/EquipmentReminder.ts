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

    /** null = otwarte. done / missed = wpis historii, bez pulpitu. */
    outcome: {
      type: String,
      enum: ["done", "missed", null],
      default: null,
    },

    /** Kiedy potwierdzono wykonanie albo brak wykonania. */
    completedAt: {
      type: Date,
      default: null,
    },

    /** Historia i jednorazowy termin po potwierdzeniu nie wracają na pulpit. */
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
