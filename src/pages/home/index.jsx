import { useState } from "react";
import CabindaSurvey from "@/pages/surveys/cabinda";
import SurveyPicker from "./SurveyPicker";
import { LUANDA_SURVEYS_ENABLED } from "@/surveys/flags";

export default function Home() {
  const [showPrelaunch, setShowPrelaunch] = useState(false);

  // Flag off: exactly the previous behaviour.
  if (!LUANDA_SURVEYS_ENABLED || showPrelaunch) return <CabindaSurvey />;
  return <SurveyPicker onPrelaunch={() => setShowPrelaunch(true)} />;
}
