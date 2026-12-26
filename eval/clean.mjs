/** An example of the `clean` option for Thai and English names. */
export const clean = (name) =>
  name
    .toLowerCase()
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
    .replace(/บริษัท|บจก\.?|บมจ\.?|หจก\.?|ห้างหุ้นส่วนจำกัด|จำกัด|\(มหาชน\)/g, " ")
    .replace(/\b(company|co|corporation|corp|inc|limited|ltd|llc)\b\.?/g, " ")
    // Titles can follow a surname, as in "Smith, Mr. John".
    .replace(/(^|[\s,])(นางสาว|น\.ส\.|นาง|นาย|คุณ|(mr|mrs|ms)\b\.?)/g, "$1");
