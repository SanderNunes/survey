import ChoiceQuestion from './ChoiceQuestion';
import GpsQuestion from './GpsQuestion';
import GridQuestion from './GridQuestion';
import LikertQuestion from './LikertQuestion';
import MultipleQuestion from './MultipleQuestion';
import NumericQuestion from './NumericQuestion';
import PhotoQuestion from './PhotoQuestion';
import TextQuestion from './TextQuestion';

export const renderers = {
  SC: ChoiceQuestion,
  MC: MultipleQuestion,
  TXT: TextQuestion,
  LIK: LikertQuestion,
  NUM: NumericQuestion,
  GRID: GridQuestion,
  GPS: GpsQuestion,
  PHOTO: PhotoQuestion,
};
