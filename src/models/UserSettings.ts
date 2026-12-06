import mongoose, {Schema} from "mongoose";

const UserSettingsSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
    },

    modules: {
      vehicles: {
        type: Boolean,
        default: true,
      },
      equipment: {
        type: Boolean,
        default: true,
      },
      insurance: {
        type: Boolean,
        default: true,
      },
      documents: {
        type: Boolean,
        default: true,
      },
      beauty: {
        type: Boolean,
        default: true,
      },
      pets: {
        type: Boolean,
        default: true,
      },
      stock: {
        type: Boolean,
        default: true,
      },
    },

    notifications: {
      pushEnabled: {
        type: Boolean,
        default: false,
      },
    },
  },
  {
    timestamps: true,
  }
);

if (mongoose.models.UserSettings) {
  delete mongoose.models.UserSettings;
}

const UserSettings = mongoose.model("UserSettings", UserSettingsSchema);

export default UserSettings;
