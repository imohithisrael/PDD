import mongoose, { Schema } from 'mongoose';

// A food the user saved for themselves, such as a family recipe or a packaged item missing from the
// catalogue. It behaves like a catalogue food in the meal tracker, simulator and food badges.
const customFoodSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    category: { type: String, required: true },
    diet: { type: String, required: true },
    serving: { type: String, required: true, trim: true, maxlength: 60 },
    servingG: { type: Number, required: true, min: 1, max: 2000 },
    nutrition: {
      kcal: { type: Number, default: 0 },
      proteinG: { type: Number, default: 0 },
      ironMg: { type: Number, default: 0 },
      fibreG: { type: Number, default: 0 },
      calciumMg: { type: Number, default: 0 },
      vitaminCMg: { type: Number, default: 0 },
    },
    fodmap: { type: Number, min: 0, max: 2, default: 1 },
    fat: { type: Number, min: 0, max: 2, default: 1 },
    spice: { type: Number, min: 0, max: 3, default: 0 },
    tags: { type: [String], default: [] },
    plants: { type: [String], default: [] },
    notes: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);
customFoodSchema.index({ userId: 1, name: 1 }, { unique: true });

export const CustomFood = mongoose.model('CustomFood', customFoodSchema);
