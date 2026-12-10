/** 켜는 변형 종류와, 코멘트에 보여 줄 이름. */
export const MUTATOR_LABELS = {
    ArithmeticOperator: '산술 연산자 바꾸기',
    AssignmentOperator: '대입 연산자 바꾸기',
    BlockStatement: '코드 블록 비우기',
    CallExpression: '함수 호출 없애기',
    ConditionalExpression: '조건을 참이나 거짓으로 고정',
    EqualityOperator: '비교 연산자 바꾸기',
    LogicalOperator: '논리 연산자 바꾸기',
    UnaryOperator: '단항 연산자 바꾸기',
    UpdateOperator: '증감 연산자 바꾸기',
};

/**
 * 끄는 변형. 문자열·객체·배열·불리언 리터럴과 화살표 함수·메서드·옵셔널 체이닝·정규식 변형은
 * 동등 변형이 많고 테스트가 잡아야 할 동작과 거리가 멀어 소음이 된다.
 */
export const EXCLUDED_MUTATORS = [
    'ArrayDeclaration',
    'ArrowFunction',
    'BooleanLiteral',
    'MethodExpression',
    'ObjectLiteral',
    'OptionalChaining',
    'Regex',
    'StringLiteral',
];
