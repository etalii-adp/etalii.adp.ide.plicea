/* What is wrong in an image: its file is no picture, whatever its name says, or it is an image of the first version of the
   tool, whose picture is another file. The service checks it whenever the file changes, from its first bytes alone; an
   empty file is no fault, since the page asks for a picture. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { imageInfo } from '../../../../../libraries/library-image/0.0.1/public';
import { earlierImage } from '../../format/earlier';

export const checks: FindingChecks = ({ start }) => {
  if (!start?.length || imageInfo(start)) {
    return [];
  }
  const earlier = earlierImage(start);
  return [
    earlier
      ? {
          message: `This image was made with an earlier version of its tool, and shows "${earlier.image}": open it to make a picture file of it`,
          severity: 'warning',
        }
      : {
          message: 'This is no PNG, JPEG, BMP or GIF picture, whatever its name says',
          severity: 'error',
        },
  ];
};
