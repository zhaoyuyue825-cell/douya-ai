import { useMembership } from "./useMembership"
import { MembershipPage } from "./MembershipPage"

export default function MembershipRoute() {
  const hook = useMembership()
  return <MembershipPage {...hook} />
}
