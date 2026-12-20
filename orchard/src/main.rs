// A local Orchard note harness, not a transaction builder or a wallet.
// Input: JSON array of 512-byte synthetic memos (hex). The ephemeral
// recipient is generated inside this process. No key is exported.
use orchard::{
    keys::{FullViewingKey, Scope, SpendingKey},
    note::{ExtractedNoteCommitment, Note, NoteVersion, Nullifier, RandomSeed, Rho},
    note_encryption::{CompactAction, CompactNoteCiphertextBytes, NoteBytesData,
        NoteCiphertextBytes, OrchardDomain, OrchardNoteEncryption},
    value::NoteValue,
};
use std::io::{self, Read};
use zcash_note_encryption::{try_note_decryption, Domain, EphemeralKeyBytes, ShieldedOutput};
use serde_json::json;

struct LocalOutput {
    ephemeral: EphemeralKeyBytes,
    cmx: ExtractedNoteCommitment,
    enc: NoteCiphertextBytes,
}
impl ShieldedOutput<OrchardDomain> for LocalOutput {
    fn ephemeral_key(&self) -> EphemeralKeyBytes { self.ephemeral.clone() }
    fn cmstar(&self) -> &ExtractedNoteCommitment { &self.cmx }
    fn enc_ciphertext(&self) -> Option<&NoteCiphertextBytes> { Some(&self.enc) }
    fn enc_ciphertext_compact(&self) -> CompactNoteCiphertextBytes {
        NoteBytesData(self.enc.0[..52].try_into().unwrap())
    }
}
fn new_recipient() -> FullViewingKey {
    loop {
        if let Some(sk) = Option::<SpendingKey>::from(SpendingKey::from_bytes(rand::random())) {
            return FullViewingKey::from(&sk)
        }
    }
}
fn roundtrip(memo: [u8; 512], receiver: &FullViewingKey, other: &FullViewingKey) -> serde_json::Value {
    let to = receiver.address_at(0u32, Scope::External);
    // An Orchard action uses the old note nullifier as rho. For this off-chain
    // output fixture we sample its encoding. There is no spent input or txid.
    let rho = loop {
        if let Some(x) = Option::<Rho>::from(Rho::from_bytes(&rand::random())) { break x }
    };
    let nf = Nullifier::from_bytes(&rho.to_bytes()).unwrap();
    let seed = RandomSeed::from_bytes(rand::random(), &rho).unwrap();
    let note = Note::from_parts(to,NoteValue::ZERO,rho,seed,NoteVersion::V2).unwrap();
    let cmx = ExtractedNoteCommitment::from(note.commitment());
    let encryptor = OrchardNoteEncryption::new(None,note,memo);
    let mut output = LocalOutput {
        ephemeral:OrchardDomain::epk_bytes(encryptor.epk()),cmx,
        enc:encryptor.encrypt_note_plaintext()
    };
    let action = CompactAction::from_parts(nf,cmx,output.ephemeral.clone(),
                                            output.enc_ciphertext_compact().0);
    let domain=OrchardDomain::for_compact_action(&action);
    let ivk=receiver.to_ivk(Scope::External).prepare();
    let wrong=other.to_ivk(Scope::External).prepare();
    let (n, recipient, received)=try_note_decryption(&domain,&ivk,&output).expect("valid note");
    assert!(recipient==to && n.value()==NoteValue::ZERO && received==memo);
    let wrong_rejected=try_note_decryption(&domain,&wrong,&output).is_none();
    let prefix=hex::encode(&output.enc.0[..16]);
    let len=output.enc.0.len();
    output.enc.0[len-1]^=1;
    let damaged_rejected=try_note_decryption(&domain,&ivk,&output).is_none();
    assert!(wrong_rejected && damaged_rejected);
    json!({"received":hex::encode(received),"ciphertextBytes":len,"ciphertextPrefix":prefix,
           "wrongRecipientRejected":wrong_rejected,"modifiedRejected":damaged_rejected})
}
fn main(){
    let mut body=String::new();
    io::stdin().take(9000).read_to_string(&mut body).unwrap();
    let data:Vec<String>=serde_json::from_str(&body).expect("expected local test memos");
    assert!((1..=8).contains(&data.len()));
    let (receiver,other)=(new_recipient(),new_recipient());
    let results:Vec<_>=data.into_iter().map(|item|{
        let mut memo=[0u8;512];
        hex::decode_to_slice(&item,&mut memo).expect("memo length");
        roundtrip(memo,&receiver,&other)
    }).collect();
    println!("{}",json!(results));
}
