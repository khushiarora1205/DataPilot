// A small, deliberately messy file so people can try the app without having data at hand.
export const SAMPLE_CSV = `id,name,age,city,department,salary,rating
1,Alice Johnson,25,New York,Engineering,"$50,000",4
2,Bob Smith,,NYC,Engineering,60000,5
3,Charlie Brown,28,Chicago,Marketing,70000,3
4,David Lee,35,Houston,Enginering,80000,4
5,Eve Adams,40,San Francisco,Sales,90000,4
6,Frank Miller,31,new york,Marketing,60k,
7,Grace Kim,29,Chicago,Sales,N/A,5
8,Henry Ford,,Houston,Engineering,72000,4
9,Ivy Chen,27,chicago,Marketing,65000,3
10,Jack Wilson,45,San Francisco,Sales,900000,4
11,Karen Davis,33,Houston,Engineering,85000,
12,Leo Martin,38,,Sales,78000,4
13,Mia Clark,26,New York,Marketing,55000,5
14,Noah Hall,30,Chicago,Sales,68000,4
15,Olivia King,,New York,Engineering,95000,4
16,Paul Young,41,Houston,,82000,3
17,Quinn Lopez,36,San Francisco,Sales,88000,4
18,Ruth Allen,32,NYC,Marketing,"$62,000",4
19,Sam Wright,28,Chicago,Engineering,71000,5
20,Tina Scott,34,Houston,Marketing,69000,4
20,Tina Scott,34,Houston,Marketing,69000,4
21,Uma Patel,29,San Francisco,Engineering,91000,
22,Victor Hugo,,New York,Sales,74000,4
`

export const makeSampleFile = () => new File([SAMPLE_CSV], 'sample_messy.csv', { type: 'text/csv' })
