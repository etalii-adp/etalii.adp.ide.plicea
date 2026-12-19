/* The content dictionaries the designer carries (etalii.adp spec 122, R5): the official ones of the OpenMath Society
   and five experimental ones it uses (combinat1, prog1, moreerrors, setname2, mathmlkeys), each as its file was written,
   with the small type system signatures of those that have one. Loaded the first time a dictionary is asked for
   (format/dictionaries.ts), on the page and on the service alike. See PROVENANCE.md for where they come from. */
import alg1_cd from './alg1.ocd' with { type: 'text' };
import altenc_cd from './altenc.ocd' with { type: 'text' };
import arith1_cd from './arith1.ocd' with { type: 'text' };
import bigfloat1_cd from './bigfloat1.ocd' with { type: 'text' };
import calculus1_cd from './calculus1.ocd' with { type: 'text' };
import combinat1_cd from './combinat1.ocd' with { type: 'text' };
import complex1_cd from './complex1.ocd' with { type: 'text' };
import error_cd from './error.ocd' with { type: 'text' };
import fns1_cd from './fns1.ocd' with { type: 'text' };
import fns2_cd from './fns2.ocd' with { type: 'text' };
import integer1_cd from './integer1.ocd' with { type: 'text' };
import interval1_cd from './interval1.ocd' with { type: 'text' };
import limit1_cd from './limit1.ocd' with { type: 'text' };
import linalg1_cd from './linalg1.ocd' with { type: 'text' };
import linalg2_cd from './linalg2.ocd' with { type: 'text' };
import list1_cd from './list1.ocd' with { type: 'text' };
import logic1_cd from './logic1.ocd' with { type: 'text' };
import mathmlattr_cd from './mathmlattr.ocd' with { type: 'text' };
import mathmlkeys_cd from './mathmlkeys.ocd' with { type: 'text' };
import mathmltypes_cd from './mathmltypes.ocd' with { type: 'text' };
import meta_cd from './meta.ocd' with { type: 'text' };
import metagrp_cd from './metagrp.ocd' with { type: 'text' };
import metasig_cd from './metasig.ocd' with { type: 'text' };
import minmax1_cd from './minmax1.ocd' with { type: 'text' };
import moreerrors_cd from './moreerrors.ocd' with { type: 'text' };
import multiset1_cd from './multiset1.ocd' with { type: 'text' };
import nums1_cd from './nums1.ocd' with { type: 'text' };
import plicea_sheet1_cd from './plicea_sheet1.ocd' with { type: 'text' };
import piece1_cd from './piece1.ocd' with { type: 'text' };
import prog1_cd from './prog1.ocd' with { type: 'text' };
import quant1_cd from './quant1.ocd' with { type: 'text' };
import relation1_cd from './relation1.ocd' with { type: 'text' };
import relation3_cd from './relation3.ocd' with { type: 'text' };
import rounding1_cd from './rounding1.ocd' with { type: 'text' };
import s_data1_cd from './s_data1.ocd' with { type: 'text' };
import s_dist1_cd from './s_dist1.ocd' with { type: 'text' };
import scscp1_cd from './scscp1.ocd' with { type: 'text' };
import scscp2_cd from './scscp2.ocd' with { type: 'text' };
import set1_cd from './set1.ocd' with { type: 'text' };
import setname1_cd from './setname1.ocd' with { type: 'text' };
import setname2_cd from './setname2.ocd' with { type: 'text' };
import sts_cd from './sts.ocd' with { type: 'text' };
import transc1_cd from './transc1.ocd' with { type: 'text' };
import veccalc1_cd from './veccalc1.ocd' with { type: 'text' };
import alg1_sts from './alg1.sts' with { type: 'text' };
import altenc_sts from './altenc.sts' with { type: 'text' };
import arith1_sts from './arith1.sts' with { type: 'text' };
import bigfloat1_sts from './bigfloat1.sts' with { type: 'text' };
import calculus1_sts from './calculus1.sts' with { type: 'text' };
import combinat1_sts from './combinat1.sts' with { type: 'text' };
import complex1_sts from './complex1.sts' with { type: 'text' };
import error_sts from './error.sts' with { type: 'text' };
import fns1_sts from './fns1.sts' with { type: 'text' };
import fns2_sts from './fns2.sts' with { type: 'text' };
import integer1_sts from './integer1.sts' with { type: 'text' };
import interval1_sts from './interval1.sts' with { type: 'text' };
import limit1_sts from './limit1.sts' with { type: 'text' };
import linalg1_sts from './linalg1.sts' with { type: 'text' };
import linalg2_sts from './linalg2.sts' with { type: 'text' };
import list1_sts from './list1.sts' with { type: 'text' };
import logic1_sts from './logic1.sts' with { type: 'text' };
import mathmltypes_sts from './mathmltypes.sts' with { type: 'text' };
import meta_sts from './meta.sts' with { type: 'text' };
import metagrp_sts from './metagrp.sts' with { type: 'text' };
import metasig_sts from './metasig.sts' with { type: 'text' };
import minmax1_sts from './minmax1.sts' with { type: 'text' };
import moreerrors_sts from './moreerrors.sts' with { type: 'text' };
import multiset1_sts from './multiset1.sts' with { type: 'text' };
import nums1_sts from './nums1.sts' with { type: 'text' };
import piece1_sts from './piece1.sts' with { type: 'text' };
import quant1_sts from './quant1.sts' with { type: 'text' };
import relation1_sts from './relation1.sts' with { type: 'text' };
import rounding1_sts from './rounding1.sts' with { type: 'text' };
import s_data1_sts from './s_data1.sts' with { type: 'text' };
import s_dist1_sts from './s_dist1.sts' with { type: 'text' };
import set1_sts from './set1.sts' with { type: 'text' };
import setname1_sts from './setname1.sts' with { type: 'text' };
import setname2_sts from './setname2.sts' with { type: 'text' };
import sts_sts from './sts.sts' with { type: 'text' };
import transc1_sts from './transc1.sts' with { type: 'text' };
import veccalc1_sts from './veccalc1.sts' with { type: 'text' };

/* every dictionary's text, by its name */
export const DICTIONARIES: Readonly<Record<string, string>> = {
  'alg1': alg1_cd,
  'altenc': altenc_cd,
  'arith1': arith1_cd,
  'bigfloat1': bigfloat1_cd,
  'calculus1': calculus1_cd,
  'combinat1': combinat1_cd,
  'complex1': complex1_cd,
  'error': error_cd,
  'fns1': fns1_cd,
  'fns2': fns2_cd,
  'integer1': integer1_cd,
  'interval1': interval1_cd,
  'limit1': limit1_cd,
  'linalg1': linalg1_cd,
  'linalg2': linalg2_cd,
  'list1': list1_cd,
  'logic1': logic1_cd,
  'mathmlattr': mathmlattr_cd,
  'mathmlkeys': mathmlkeys_cd,
  'mathmltypes': mathmltypes_cd,
  'meta': meta_cd,
  'metagrp': metagrp_cd,
  'metasig': metasig_cd,
  'minmax1': minmax1_cd,
  'moreerrors': moreerrors_cd,
  'multiset1': multiset1_cd,
  'nums1': nums1_cd,
  'piece1': piece1_cd,
  'plicea_sheet1': plicea_sheet1_cd,
  'prog1': prog1_cd,
  'quant1': quant1_cd,
  'relation1': relation1_cd,
  'relation3': relation3_cd,
  'rounding1': rounding1_cd,
  's_data1': s_data1_cd,
  's_dist1': s_dist1_cd,
  'scscp1': scscp1_cd,
  'scscp2': scscp2_cd,
  'set1': set1_cd,
  'setname1': setname1_cd,
  'setname2': setname2_cd,
  'sts': sts_cd,
  'transc1': transc1_cd,
  'veccalc1': veccalc1_cd,
};
/* every signature file's text, by the name of its dictionary */
export const SIGNATURES: Readonly<Record<string, string>> = {
  'alg1': alg1_sts,
  'altenc': altenc_sts,
  'arith1': arith1_sts,
  'bigfloat1': bigfloat1_sts,
  'calculus1': calculus1_sts,
  'combinat1': combinat1_sts,
  'complex1': complex1_sts,
  'error': error_sts,
  'fns1': fns1_sts,
  'fns2': fns2_sts,
  'integer1': integer1_sts,
  'interval1': interval1_sts,
  'limit1': limit1_sts,
  'linalg1': linalg1_sts,
  'linalg2': linalg2_sts,
  'list1': list1_sts,
  'logic1': logic1_sts,
  'mathmltypes': mathmltypes_sts,
  'meta': meta_sts,
  'metagrp': metagrp_sts,
  'metasig': metasig_sts,
  'minmax1': minmax1_sts,
  'moreerrors': moreerrors_sts,
  'multiset1': multiset1_sts,
  'nums1': nums1_sts,
  'piece1': piece1_sts,
  'quant1': quant1_sts,
  'relation1': relation1_sts,
  'rounding1': rounding1_sts,
  's_data1': s_data1_sts,
  's_dist1': s_dist1_sts,
  'set1': set1_sts,
  'setname1': setname1_sts,
  'setname2': setname2_sts,
  'sts': sts_sts,
  'transc1': transc1_sts,
  'veccalc1': veccalc1_sts,
};
