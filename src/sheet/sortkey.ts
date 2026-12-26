import { compare, type Scalar } from './calc'
export const compareLoose = (a: Scalar, b: Scalar): number => compare(a, b)
