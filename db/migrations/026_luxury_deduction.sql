-- 취미 / 명품. 적립 표에 차감(음수 금액)을 허용한다. 적립금에서 따로 빼야 할 때(예: 다른 용도로 꺼내 씀) 한 줄로 적는다.
-- 양수는 적립, 음수는 차감이다. 0원은 의미가 없어 막는다. 남은 돈 = 적립·차감 합계 - 산 가격 합계는 그대로다.
-- 이전 코드도 음수 행을 그대로 더해 읽으므로 배포 전에 적용해도 호환된다.
ALTER TABLE luxury_deposits DROP CONSTRAINT IF EXISTS luxury_deposits_amount_check;
ALTER TABLE luxury_deposits ADD CONSTRAINT luxury_deposits_amount_check
 CHECK(amount <> 0 AND amount BETWEEN -1000000000 AND 1000000000);
