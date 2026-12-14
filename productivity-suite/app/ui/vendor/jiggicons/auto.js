// For pages with no build step: defines <jigg-icon> with all 80 free icons.
//   <script type="module" src="https://cdn.jsdelivr.net/npm/jiggicons/auto.js"></script>
//   <jigg-icon name="bell" variant="solid" sound></jigg-icon>
import { define, register } from './src/element.js';
import * as icons from './icons/index.js';

register(Object.values(icons));
define();
