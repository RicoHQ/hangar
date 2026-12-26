/** What each function wants, shown while typing. Optional parts are in [brackets]. */
const T = `Everyday
SUM|number1, [number2], …|Adds numbers together
AVERAGE|number1, [number2], …|The mean of the numbers
COUNT|value1, [value2], …|How many are numbers
COUNTA|value1, [value2], …|How many aren't empty
COUNTBLANK|range|How many are empty
MIN|number1, [number2], …|The smallest number
MAX|number1, [number2], …|The largest number
IF|test, value_if_true, [value_if_false]|One answer when true, another when false
IFS|test1, value1, [test2, value2], …|The first answer whose test is true
SUMIF|range, criterion, [sum_range]|Adds the numbers that match a rule
SUMIFS|sum_range, range1, criterion1, …|Adds the numbers that match every rule
COUNTIF|range, criterion|Counts the cells that match a rule
COUNTIFS|range1, criterion1, …|Counts the rows that match every rule
AVERAGEIF|range, criterion, [average_range]|The mean of what matches a rule
AVERAGEIFS|average_range, range1, criterion1, …|The mean of what matches every rule
MAXIFS|max_range, range1, criterion1, …|The largest that matches every rule
MINIFS|min_range, range1, criterion1, …|The smallest that matches every rule
XLOOKUP|what, look_in, return_from, [if_not_found], [match_mode], [search_mode]|Finds a value and returns what's beside it
VLOOKUP|what, table, column, [approximate]|Finds a value in the first column of a table
ROUND|number, [digits]|Rounds to a number of decimals
IFERROR|value, value_if_error|Replaces an error with something else
TODAY||Today's date
NOW||The date and time right now
Logic
AND|test1, [test2], …|True when all are true
OR|test1, [test2], …|True when any is true
NOT|test|Turns true into false
XOR|test1, [test2], …|True when an odd number are true
IFNA|value, value_if_na|Replaces #N/A
SWITCH|value, case1, result1, …, [default]|Picks the result of the matching case
TRUE||
FALSE||
LET|name1, value1, …, calculation|Names parts of a long formula
LAMBDA|[parameter1, …], calculation|Makes your own function
MAP|array, lambda|Runs a function on every value
REDUCE|start, array, lambda(total, value)|Boils a list down to one value
SCAN|start, array, lambda(total, value)|Like REDUCE, showing every step
BYROW|array, lambda(row)|One answer per row
BYCOL|array, lambda(column)|One answer per column
MAKEARRAY|rows, columns, lambda(row, column)|Builds a block of values
ISOMITTED|parameter|
Looking up
HLOOKUP|what, table, row, [approximate]|Finds a value in the first row of a table
LOOKUP|what, look_in, [return_from]|Finds a value in a sorted list
MATCH|what, look_in, [type]|The position of a value in a list
XMATCH|what, look_in, [match_mode], [search_mode]|The position of a value in a list
INDEX|array, row, [column]|The value at a position
OFFSET|start, rows, columns, [height], [width]|A range that starts elsewhere
INDIRECT|text, [a1]|The cell that a text names
CHOOSE|number, value1, [value2], …|Picks from a list by number
ROW|[cell]|
ROWS|array|
COLUMN|[cell]|
COLUMNS|array|
ADDRESS|row, column, [abs], [a1], [sheet]|The name of a cell as text
FORMULATEXT|cell|Shows a cell's formula
HYPERLINK|url, [text]|A link
AREAS|reference|
SHEET|[value]|
SHEETS||
TRANSPOSE|array|Swaps rows and columns
IMPORTFILE|file_name, [sheet_and_range]|Reads another spreadsheet in this project
ASKDATA|file_name, sql|Asks a database in this project
Lists that fill themselves
FILTER|array, include, [if_empty]|Only the rows that match
SORT|array, [column], [order], [by_column]|Sorted, 1 up or -1 down
SORTBY|array, by1, [order1], …|Sorted by another list
UNIQUE|array, [by_column], [exactly_once]|Each value once
SEQUENCE|rows, [columns], [start], [step]|Counts up
RANDARRAY|[rows], [columns], [min], [max], [whole]|Random numbers
TAKE|array, rows, [columns]|The first (or last) rows
DROP|array, rows, [columns]|Without the first (or last) rows
CHOOSECOLS|array, column1, …|Only these columns
CHOOSEROWS|array, row1, …|Only these rows
VSTACK|array1, [array2], …|Puts lists under each other
HSTACK|array1, [array2], …|Puts lists side by side
TOCOL|array, [ignore], [by_column]|Everything in one column
TOROW|array, [ignore], [by_column]|Everything in one row
WRAPROWS|list, per_row, [pad]|
WRAPCOLS|list, per_column, [pad]|
EXPAND|array, rows, [columns], [pad]|
TRIMRANGE|range|Without empty edges
GROUPBY|row_fields, values, function, [headers], [totals], [sort]|A small pivot table
PERCENTOF|part, whole|
ARRAYFORMULA|array|
Text
CONCAT|text1, [text2], …|Joins text
TEXTJOIN|between, skip_empty, text1, …|Joins text with something in between
LEFT|text, [count]|The first letters
RIGHT|text, [count]|The last letters
MID|text, start, count|Letters from the middle
LEN|text|How many letters
TRIM|text|Removes extra spaces
UPPER|text|CAPITALS
LOWER|text|small letters
PROPER|text|Capital First Letters
SUBSTITUTE|text, old, new, [which]|Replaces text
REPLACE|text, start, count, new|Replaces by position
FIND|find, within, [start]|Position of text, minding capitals
SEARCH|find, within, [start]|Position of text
TEXT|value, format|A number as text, such as "0.00"
VALUE|text|Text as a number
NUMBERVALUE|text, [decimal], [group]|
TEXTBEFORE|text, delimiter, [which]|What comes before
TEXTAFTER|text, delimiter, [which]|What comes after
TEXTSPLIT|text, columns_by, [rows_by]|Splits into cells
SPLIT|text, delimiter|Splits into cells
REGEXTEST|text, pattern|Does the pattern match?
REGEXEXTRACT|text, pattern|The part that matches
REGEXREPLACE|text, pattern, new|Replaces what matches
EXACT|text1, text2|
REPT|text, times|Repeats text
CHAR|number|
UNICHAR|number|
CODE|text|
UNICODE|text|
CLEAN|text|
T|value|
DOLLAR|number, [decimals]|
FIXED|number, [decimals], [no_commas]|
CONCATENATE|text1, …|
ENCODEURL|text|
VALUETOTEXT|value|
ARRAYTOTEXT|array|
ISEMAIL|text|
ISURL|text|
Dates and times
DATE|year, month, day|Makes a date
TIME|hour, minute, second|Makes a time
YEAR|date|
MONTH|date|
DAY|date|
HOUR|time|
MINUTE|time|
SECOND|time|
WEEKDAY|date, [type]|1 is Sunday, unless type says otherwise
WEEKNUM|date, [type]|
ISOWEEKNUM|date|
EDATE|start, months|The same day some months later
EOMONTH|start, months|The last day of a month
DATEDIF|start, end, "Y" "M" or "D"|Whole years, months or days between
DAYS|end, start|
NETWORKDAYS|start, end, [holidays]|Working days between
NETWORKDAYS.INTL|start, end, [weekend], [holidays]|
WORKDAY|start, days, [holidays]|A date some working days later
WORKDAY.INTL|start, days, [weekend], [holidays]|
YEARFRAC|start, end, [basis]|
DATEVALUE|text|
TIMEVALUE|text|
DAYS360|start, end, [european]|
Maths
PRODUCT|number1, …|Multiplies
SUMPRODUCT|array1, [array2], …|Multiplies lists and adds up
ABS|number|Without the minus sign
SQRT|number|
POWER|number, power|
EXP|number|
LN|number|
LOG|number, [base]|
LOG10|number|
MOD|number, divisor|What's left after dividing
QUOTIENT|number, divisor|
INT|number|Rounds down
TRUNC|number, [digits]|Cuts off decimals
ROUNDUP|number, digits|
ROUNDDOWN|number, digits|
MROUND|number, multiple|
CEILING|number, [multiple]|
FLOOR|number, [multiple]|
CEILING.MATH|number, [multiple], [mode]|
FLOOR.MATH|number, [multiple], [mode]|
EVEN|number|
ODD|number|
SIGN|number|
GCD|number1, …|
LCM|number1, …|
FACT|number|
COMBIN|n, k|
COMBINA|n, k|
PERMUT|n, k|
RAND||A random number from 0 to 1
RANDBETWEEN|from, to|A random whole number
PI||
SIN|angle|In radians
COS|angle|
TAN|angle|
ASIN|number|
ACOS|number|
ATAN|number|
ATAN2|x, y|
SINH|number|
COSH|number|
TANH|number|
DEGREES|radians|
RADIANS|degrees|
SUBTOTAL|kind, range1, …|Skips rows hidden by a filter. 9 sums, 1 averages
AGGREGATE|kind, options, range, [k]|
SUMSQ|number1, …|
SUMXMY2|x, y|
MMULT|array1, array2|
MINVERSE|array|
MDETERM|array|
MUNIT|size|
ROMAN|number|
ARABIC|text|
BASE|number, base, [length]|
DECIMAL|text, base|
MULTINOMIAL|number1, …|
SERIESSUM|x, n, m, coefficients|
Statistics
MEDIAN|number1, …|The middle number
MODE.SNGL|number1, …|The most common number
MODE.MULT|number1, …|
STDEV.S|number1, …|Spread of a sample
STDEV.P|number1, …|Spread of everything
VAR.S|number1, …|
VAR.P|number1, …|
LARGE|array, k|The k-th largest
SMALL|array, k|The k-th smallest
RANK.EQ|number, list, [ascending]|
RANK.AVG|number, list, [ascending]|
PERCENTILE.INC|array, k|
PERCENTILE.EXC|array, k|
QUARTILE.INC|array, quarter|
QUARTILE.EXC|array, quarter|
PERCENTRANK.INC|array, x|
CORREL|array1, array2|How closely two lists move together
SLOPE|known_y, known_x|
INTERCEPT|known_y, known_x|
RSQ|known_y, known_x|
FORECAST.LINEAR|x, known_y, known_x|
TREND|known_y, [known_x], [new_x]|
GROWTH|known_y, [known_x], [new_x]|
LINEST|known_y, [known_x], [constant], [stats]|
LOGEST|known_y, [known_x], [constant], [stats]|
FREQUENCY|data, bins|
GEOMEAN|number1, …|
HARMEAN|number1, …|
TRIMMEAN|array, share|
AVEDEV|number1, …|
DEVSQ|number1, …|
SKEW|number1, …|
KURT|number1, …|
COVARIANCE.S|array1, array2|
COVARIANCE.P|array1, array2|
STEYX|known_y, known_x|
NORM.DIST|x, mean, sd, cumulative|
NORM.INV|probability, mean, sd|
NORM.S.DIST|z, cumulative|
NORM.S.INV|probability|
T.DIST|x, df, cumulative|
T.DIST.2T|x, df|
T.INV|probability, df|
T.INV.2T|probability, df|
T.TEST|array1, array2, tails, type|
CHISQ.DIST|x, df, cumulative|
CHISQ.INV|probability, df|
CHISQ.TEST|actual, expected|
F.DIST|x, df1, df2, cumulative|
F.INV|probability, df1, df2|
F.TEST|array1, array2|
Z.TEST|array, x, [sigma]|
BINOM.DIST|successes, trials, probability, cumulative|
BINOM.INV|trials, probability, alpha|
POISSON.DIST|x, mean, cumulative|
EXPON.DIST|x, lambda, cumulative|
WEIBULL.DIST|x, alpha, beta, cumulative|
GAMMA.DIST|x, alpha, beta, cumulative|
BETA.DIST|x, alpha, beta, cumulative|
LOGNORM.DIST|x, mean, sd, cumulative|
HYPGEOM.DIST|successes, sample, population_s, population, cumulative|
CONFIDENCE.NORM|alpha, sd, size|
CONFIDENCE.T|alpha, sd, size|
STANDARDIZE|x, mean, sd|
PROB|x_range, probabilities, from, [to]|
AVERAGEA|value1, …|
MAXA|value1, …|
MINA|value1, …|
Money
PMT|rate, periods, present, [future], [type]|The payment on a loan
IPMT|rate, period, periods, present, [future], [type]|The interest part of a payment
PPMT|rate, period, periods, present, [future], [type]|The principal part of a payment
PV|rate, periods, payment, [future], [type]|
FV|rate, periods, payment, [present], [type]|What savings grow to
NPER|rate, payment, present, [future], [type]|
RATE|periods, payment, present, [future], [type], [guess]|
NPV|rate, value1, …|
IRR|values, [guess]|
XNPV|rate, values, dates|
XIRR|values, dates, [guess]|
MIRR|values, finance_rate, reinvest_rate|
CUMIPMT|rate, periods, present, start, end, type|
CUMPRINC|rate, periods, present, start, end, type|
EFFECT|nominal_rate, periods|
NOMINAL|effective_rate, periods|
SLN|cost, salvage, life|
SYD|cost, salvage, life, period|
DB|cost, salvage, life, period, [month]|
DDB|cost, salvage, life, period, [factor]|
VDB|cost, salvage, life, start, end, [factor], [no_switch]|
RRI|periods, present, future|
PDURATION|rate, present, future|
FVSCHEDULE|principal, rates|
PRICE|settlement, maturity, rate, yield, redemption, frequency, [basis]|
YIELD|settlement, maturity, rate, price, redemption, frequency, [basis]|
DURATION|settlement, maturity, coupon, yield, frequency, [basis]|
MDURATION|settlement, maturity, coupon, yield, frequency, [basis]|
DISC|settlement, maturity, price, redemption, [basis]|
INTRATE|settlement, maturity, investment, redemption, [basis]|
RECEIVED|settlement, maturity, investment, discount, [basis]|
ACCRINT|issue, first, settlement, rate, par, frequency, [basis]|
TBILLPRICE|settlement, maturity, discount|
TBILLYIELD|settlement, maturity, price|
DOLLARDE|price, fraction|
DOLLARFR|price, fraction|
Checks
ISBLANK|value|Is it empty?
ISERROR|value|Is it an error?
ISERR|value|
ISNA|value|
ISNUMBER|value|
ISTEXT|value|
ISNONTEXT|value|
ISLOGICAL|value|
ISEVEN|number|
ISODD|number|
ISFORMULA|cell|
ISREF|value|
TYPE|value|
N|value|
NA||
ERROR.TYPE|error|
CELL|what, [cell]|
INFO|what|
Database lists
DSUM|table, field, criteria|
DAVERAGE|table, field, criteria|
DCOUNT|table, field, criteria|
DCOUNTA|table, field, criteria|
DGET|table, field, criteria|
DMAX|table, field, criteria|
DMIN|table, field, criteria|
DPRODUCT|table, field, criteria|
DSTDEV|table, field, criteria|
DVAR|table, field, criteria|
Engineering
CONVERT|number, from_unit, to_unit|Changes units, such as "mi" to "km"
BIN2DEC|number|
BIN2HEX|number, [places]|
DEC2BIN|number, [places]|
DEC2HEX|number, [places]|
DEC2OCT|number, [places]|
HEX2BIN|number, [places]|
HEX2DEC|number|
OCT2DEC|number|
BITAND|a, b|
BITOR|a, b|
BITXOR|a, b|
BITLSHIFT|number, shift|
BITRSHIFT|number, shift|
COMPLEX|real, imaginary, [suffix]|
IMABS|complex|
IMSUM|complex1, …|
IMPRODUCT|complex1, …|
IMDIV|complex1, complex2|
IMREAL|complex|
IMAGINARY|complex|
DELTA|a, [b]|
GESTEP|number, [step]|
ERF|lower, [upper]|
ERFC|x|
BESSELJ|x, n|`
export type Help = { n: string; a: string; d: string; g: string }
export const HELP = new Map<string, Help>(); export const GROUPS: [string, string[]][] = []
{ let g = ''; for (const l of T.split('\n')) { if (!l.includes('|')) { g = l; GROUPS.push([g, []]); continue } const [n, a, d] = l.split('|'); HELP.set(n, { n, a, d, g }); GROUPS[GROUPS.length - 1][1].push(n) } }
